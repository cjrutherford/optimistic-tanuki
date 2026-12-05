import {
  scanSourceCommunities,
  repairSourceCommunityRegister,
} from './community-directory-census';
import {
  lockSocialRuntimeAuthority,
  trustedDirectoryRuntimeEpochs,
  SOCIAL_AUTHORITY_COLUMNS,
} from './social-authority';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Repository,
  EntityManager,
  Equal,
  ILike,
  IsNull,
  MoreThan,
  In,
  ArrayContains,
} from 'typeorm';
import { RpcException } from '@nestjs/microservices';
import { randomUUID } from 'node:crypto';
import { Community } from '../../entities/community.entity';
import { CommunityDirectoryChange } from '../../entities/community-directory-change.entity';
import {
  lockCommunityDirectoryWrite,
  recordCommunityChange,
  saveCommunityWithDirectoryChange,
} from './community-directory-outbox';
import {
  CommunityMember,
  CommunityMemberRole,
  CommunityMembershipStatus,
} from '../../entities/community-member.entity';
import { CommunityInvite } from '../../entities/community-invite.entity';
import { CommunityElection } from '../../entities/community-election.entity';
import { ElectionCandidate } from '../../entities/election-candidate.entity';
import { ElectionVote } from '../../entities/election-vote.entity';
import {
  resolveMembershipLifecycleTransition,
  CreateCommunityDto,
  UpdateCommunityDto,
  SearchCommunityDto,
  JoinCommunityDto,
  InviteToCommunityDto,
} from '@optimistic-tanuki/models';
import {
  communityMembershipStatusToLifecycleState,
  lifecycleStateToCommunityMembershipStatus,
  CommunityMembershipAuditEvent,
} from './community-membership-lifecycle';
import { CommunityMembershipAudit } from '../../entities/community-membership-audit.entity';
import {
  scanDirectoryRegister,
  readDirectoryRegisterSnapshot,
  scanDirectoryRegisterV2,
  readDirectoryRegisterSnapshotV2,
  readCurrentDirectoryRegister,
  readCurrentDirectoryGeography,
  SocialCaptureIncarnation,
} from './community-directory-register-read';

/** Email invitations expire 7 days after creation; tokens are single-use. */
export const COMMUNITY_INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Claim tokens are returned only on creation. Every other read path strips
 * them so invitation links can never leak through list/detail responses.
 */
function sanitizeInvite(invite: CommunityInvite): CommunityInvite {
  const { token: _token, ...rest } = invite;
  return rest as CommunityInvite;
}

/** Convert a community name to a URL-safe slug, e.g. "My Cool Community" → "my-cool-community" */
function toSlug(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

@Injectable()
export class CommunityService {
  private withBoundedRegisterRead<T>(
    read: (manager: EntityManager) => Promise<T>
  ): Promise<T> {
    return this.communityRepo.manager.transaction(async (manager) => {
      await manager.query("SET LOCAL lock_timeout = '2s'");
      await manager.query("SET LOCAL statement_timeout = '5s'");
      return read(manager);
    });
  }

  async scanSourceCommunities(
    identity: SocialCaptureIncarnation,
    afterCommunityId: string | null,
    limit: number
  ) {
    return this.withBoundedRegisterRead((manager) =>
      scanSourceCommunities(manager, identity, afterCommunityId, limit)
    );
  }

  async repairSourceCommunityRegister(
    identity: SocialCaptureIncarnation,
    communityId: string
  ) {
    return this.withBoundedRegisterRead((manager) =>
      repairSourceCommunityRegister(manager, identity, communityId)
    );
  }

  async scanDirectoryRegisterV2(
    identity: SocialCaptureIncarnation,
    afterCommunityId: string | null,
    limit: number
  ) {
    return this.withBoundedRegisterRead((manager) =>
      scanDirectoryRegisterV2(manager, identity, afterCommunityId, limit)
    );
  }

  async readDirectoryRegisterSnapshotV2(
    identity: SocialCaptureIncarnation,
    communityId: string,
    changeToken: string
  ) {
    return this.withBoundedRegisterRead((manager) =>
      readDirectoryRegisterSnapshotV2(
        manager,
        identity,
        communityId,
        changeToken
      )
    );
  }

  async readCurrentDirectoryRegister(
    identity: SocialCaptureIncarnation,
    communityId: string
  ) {
    return this.withBoundedRegisterRead((manager) =>
      readCurrentDirectoryRegister(manager, identity, communityId)
    );
  }

  async readCurrentDirectoryGeography(
    identity: SocialCaptureIncarnation,
    communityId: string
  ) {
    return this.withBoundedRegisterRead((manager) =>
      readCurrentDirectoryGeography(manager, identity, communityId)
    );
  }

  async scanDirectoryRegister(
    sourceEpoch: string,
    afterCommunityId: string | null,
    limit: number
  ) {
    return this.withBoundedRegisterRead((manager) =>
      scanDirectoryRegister(manager, sourceEpoch, afterCommunityId, limit)
    );
  }

  async readDirectoryRegisterSnapshot(
    sourceEpoch: string,
    communityId: string,
    changeToken: string
  ) {
    return this.withBoundedRegisterRead((manager) =>
      readDirectoryRegisterSnapshot(
        manager,
        sourceEpoch,
        communityId,
        changeToken
      )
    );
  }
  private readonly logger = new Logger('Social Service | Community Service');
  constructor(
    @InjectRepository(Community)
    private readonly communityRepo: Repository<Community>,
    @InjectRepository(CommunityMember)
    private readonly memberRepo: Repository<CommunityMember>,
    @InjectRepository(CommunityInvite)
    private readonly inviteRepo: Repository<CommunityInvite>,
    @InjectRepository(CommunityElection)
    private readonly electionRepo: Repository<CommunityElection>,
    @InjectRepository(ElectionCandidate)
    private readonly candidateRepo: Repository<ElectionCandidate>,
    @InjectRepository(ElectionVote)
    private readonly voteRepo: Repository<ElectionVote>,
    @InjectRepository(CommunityMembershipAudit)
    private readonly membershipAuditRepo: Repository<CommunityMembershipAudit>
  ) {}

  /** Generate a slug from a name, appending a numeric suffix if the base slug is taken. */
  private async generateUniqueSlug(base: string): Promise<string> {
    const baseSlug = toSlug(base);
    // Fetch all existing slugs that start with this base in one query
    const conflicting = await this.communityRepo
      .createQueryBuilder('c')
      .select('c.slug')
      .where('c.slug LIKE :pattern', { pattern: `${baseSlug}%` })
      .getMany();

    const existingSlugs = new Set(conflicting.map((c) => c.slug));
    // A slug a community was renamed away from still redirects to it, so it is never reused.
    const formerRows = await this.communityRepo
      .createQueryBuilder('c')
      .select('c.formerSlugs')
      .where(
        'EXISTS (SELECT 1 FROM unnest(c."formerSlugs") f WHERE f LIKE :pattern)',
        { pattern: `${baseSlug}%` }
      )
      .getMany();
    for (const row of formerRows)
      for (const former of row.formerSlugs ?? []) existingSlugs.add(former);

    if (!existingSlugs.has(baseSlug)) {
      return baseSlug;
    }

    for (let i = 2; i <= 999; i++) {
      const candidate = `${baseSlug}-${i}`;
      if (!existingSlugs.has(candidate)) {
        return candidate;
      }
    }

    // Fallback: append a short random suffix
    return `${baseSlug}-${Date.now().toString(36)}`;
  }

  async create(
    dto: CreateCommunityDto,
    userId: string,
    profileId: string,
    appScope = 'social'
  ): Promise<Community> {
    const existing = await this.communityRepo.findOne({
      where: { name: dto.name, appScope },
    });
    if (existing) {
      throw new RpcException('Community with this name already exists');
    }

    const tags = (dto.tags || []).map((name, index) => ({
      id: `${Date.now()}-${index}`,
      name,
    }));

    if (
      dto.slug &&
      (await this.communityRepo.findOne({
        where: { formerSlugs: ArrayContains([dto.slug]) },
      }))
    ) {
      throw new RpcException('A community with this slug already exists');
    }
    const slug = dto.slug ? dto.slug : await this.generateUniqueSlug(dto.name);

    const community = this.communityRepo.create({
      name: dto.name,
      slug,
      description: dto.description || '',
      ownerId: userId,
      ownerProfileId: profileId,
      appScope,
      isPrivate: dto.isPrivate || false,
      joinPolicy: dto.joinPolicy || 'public',
      tags,
      memberCount: 1,
      bannerAssetId: dto.bannerAssetId,
      logoAssetId: dto.logoAssetId,
      localityType: dto.localityType ?? null,
      countryCode: dto.countryCode ?? null,
      adminArea: dto.adminArea ?? null,
      city: dto.city ?? null,
      lat: dto.lat ?? null,
      lng: dto.lng ?? null,
      population: dto.population ?? null,
      parentId: dto.parentId ?? null,
      highlights: dto.highlights ?? null,
      imageUrl: dto.imageUrl ?? null,
      timezone: dto.timezone ?? null,
    });

    return this.communityRepo.manager.transaction(async (manager) => {
      await lockCommunityDirectoryWrite(manager);
      const saved = await manager.save(Community, community);
      const ownerMember = this.memberRepo.create({
        communityId: saved.id,
        userId,
        profileId,
        role: CommunityMemberRole.OWNER,
        status: CommunityMembershipStatus.APPROVED,
      });
      await manager.save(CommunityMember, ownerMember);
      await recordCommunityChange(manager, saved.id, 'changed');
      return saved;
    });
  }

  async findBySlug(
    slug: string,
    requestingProfileId?: string
  ): Promise<Community | null> {
    const community = await this.communityRepo.findOne({ where: { slug } });
    if (!community) {
      // A slug the community was renamed away from: tell the caller the current slug to redirect to.
      const renamed = await this.communityRepo.findOne({
        where: { formerSlugs: ArrayContains([slug]) },
      });
      if (!renamed) return null;
      const withMembers = await this.addMemberInfo(
        renamed,
        requestingProfileId
      );
      return Object.assign(withMembers, { redirectToSlug: renamed.slug });
    }
    const withMembers = await this.addMemberInfo(
      community,
      requestingProfileId
    );
    // A merged locality keeps its slug; callers follow this to the town that absorbed it.
    if (community.mergedIntoId) {
      const target = await this.communityRepo.findOne({
        where: { id: community.mergedIntoId },
        select: { slug: true },
      });
      return Object.assign(withMembers, {
        mergedIntoSlug: target?.slug ?? null,
      });
    }
    return withMembers;
  }

  /** Return all communities that are locality-based (have a slug/localityType set). */
  async listLocality(
    appScope?: string,
    localityType?: string
  ): Promise<Community[]> {
    const qb = this.communityRepo
      .createQueryBuilder('c')
      .where('c.slug IS NOT NULL')
      .andWhere('c.mergedIntoId IS NULL');
    if (appScope) {
      qb.andWhere('c.appScope = :appScope', { appScope });
    }
    if (localityType) {
      qb.andWhere('c.localityType = :localityType', { localityType });
    }
    qb.orderBy('c.memberCount', 'DESC').addOrderBy('c.name', 'ASC');
    const communities = await qb.getMany();
    return Promise.all(communities.map((c) => this.addMemberInfo(c)));
  }

  /** Return the direct sub-communities of a given parent community. */
  async getSubCommunities(parentId: string): Promise<Community[]> {
    const parentCommunity = await this.communityRepo.findOne({
      where: { id: parentId },
    });

    const [directChildren, legacyCityCommunities] = await Promise.all([
      this.communityRepo.find({
        where: { parentId },
        order: { memberCount: 'DESC', name: 'ASC' },
      }),
      parentCommunity?.city
        ? this.communityRepo.find({
            where: {
              appScope: parentCommunity.appScope,
              city: parentCommunity.city,
              parentId: null,
            },
            order: { memberCount: 'DESC', name: 'ASC' },
          })
        : Promise.resolve([]),
    ]);

    const normalizedLegacyCommunities = legacyCityCommunities.filter(
      (community) => {
        if (community.id === parentId) {
          return false;
        }

        if (community.localityType === 'city') {
          return false;
        }

        if (
          parentCommunity?.adminArea &&
          community.adminArea !== parentCommunity.adminArea
        ) {
          return false;
        }

        if (
          parentCommunity?.countryCode &&
          community.countryCode !== parentCommunity.countryCode
        ) {
          return false;
        }

        return true;
      }
    );

    const seen = new Set<string>();
    const communities = [
      ...directChildren,
      ...normalizedLegacyCommunities,
    ].filter((community) => {
      if (seen.has(community.id)) {
        return false;
      }

      seen.add(community.id);
      return true;
    });

    return Promise.all(communities.map((c) => this.addMemberInfo(c)));
  }

  async assertDirectoryReady(): Promise<void> {
    // An epoch cannot prove that inactive changes were reconciled across both stores.
    throw new RpcException(
      'Directory recovery reconciliation is not implemented'
    );
  }

  private async withDirectoryEpoch<T>(
    expectedSourceEpoch: string,
    read: (manager: EntityManager) => Promise<T>,
    recovery = false
  ): Promise<T> {
    if (
      typeof expectedSourceEpoch !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        expectedSourceEpoch
      )
    ) {
      throw new RpcException('Invalid expected source epoch');
    }
    return this.communityRepo.manager.transaction(async (manager) => {
      // Fencing and rotation update this row and therefore wait for this read to finish.
      if (recovery) {
        const rows = await manager.query(
          `SELECT ${SOCIAL_AUTHORITY_COLUMNS} FROM community_directory_epoch WHERE id = 1 FOR SHARE`
        );
        if (
          rows.length !== 1 ||
          rows[0].fenced !== true ||
          rows[0].phase !== 'fenced' ||
          rows[0].sourceEpoch !== expectedSourceEpoch.toLowerCase()
        )
          throw new RpcException(
            'Directory source epoch is missing, fenced, or stale'
          );
      } else {
        const row = await lockSocialRuntimeAuthority(
          manager,
          trustedDirectoryRuntimeEpochs()
        );
        if (row.sourceEpoch !== expectedSourceEpoch.toLowerCase())
          throw new RpcException('Directory source epoch is stale');
      }
      return read(manager);
    });
  }

  private async withActiveDirectoryAuthority<T>(
    read: (manager: EntityManager) => Promise<T>
  ): Promise<T> {
    return this.communityRepo.manager.transaction(async (manager) => {
      await lockSocialRuntimeAuthority(
        manager,
        trustedDirectoryRuntimeEpochs()
      );
      return read(manager);
    });
  }

  async directorySnapshot(
    id: string,
    expectedSourceEpoch: string,
    recovery = false
  ): Promise<Community | null> {
    if (
      typeof id !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        id
      )
    )
      throw new RpcException('Invalid community id');
    return this.withDirectoryEpoch(
      expectedSourceEpoch,
      async (manager) => {
        const community = await manager.getRepository(Community).findOne({
          where: {
            id,
            appScope: 'local-hub',
            isPrivate: false,
            localityType: In(['city', 'town']),
            mergedIntoId: IsNull(),
          },
          select: {
            id: true,
            name: true,
            slug: true,
            adminArea: true,
            appScope: true,
            isPrivate: true,
            localityType: true,
          },
        });
        return community?.adminArea === 'Development fixture'
          ? null
          : community;
      },
      recovery
    );
  }

  async directoryMembership(
    revision: string,
    communityId: string,
    expectedSourceEpoch: string,
    expectedEventNonce: string
  ): Promise<
    | { status: 'absent' }
    | {
        status: 'pending';
        eventNonce: string;
        sourceEpoch: string;
        snapshot: Community | null;
      }
  > {
    if (
      typeof revision !== 'string' ||
      !/^[1-9][0-9]{0,18}$/.test(revision) ||
      typeof communityId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        communityId
      )
    )
      throw new RpcException('Invalid event identity');
    if (
      typeof expectedEventNonce !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        expectedEventNonce
      )
    )
      throw new RpcException('Invalid event nonce');
    return this.withDirectoryEpoch(expectedSourceEpoch, async (manager) => {
      const rows = await manager.query(
        `SELECT e."communityId" AS "eventCommunityId", e."sourceEpoch" AS "eventSourceEpoch", e."eventNonce" AS "eventNonce", c.id, c.name, c.slug, c."adminArea", c."appScope", c."isPrivate", c."localityType"
        FROM community_directory_change e LEFT JOIN community c ON c.id = e."communityId"
          AND c."appScope" = 'local-hub' AND c."isPrivate" = false AND c."localityType" IN ('city', 'town') AND c."mergedIntoId" IS NULL AND c."adminArea" IS DISTINCT FROM 'Development fixture'
        WHERE e.revision = $1`,
        [revision]
      );
      if (!rows.length) return { status: 'absent' as const };
      const { eventCommunityId, eventSourceEpoch, eventNonce, ...snapshot } =
        rows[0];
      if (
        eventCommunityId !== communityId.toLowerCase() ||
        eventSourceEpoch !== expectedSourceEpoch.toLowerCase() ||
        eventNonce !== expectedEventNonce.toLowerCase()
      )
        throw new RpcException('Event identity collision');
      return {
        status: 'pending' as const,
        eventNonce,
        sourceEpoch: eventSourceEpoch,
        snapshot: snapshot.id ? snapshot : null,
      };
    });
  }

  async directoryUnread(after?: string): Promise<CommunityDirectoryChange[]> {
    if (
      after !== undefined &&
      (typeof after !== 'string' || !/^[1-9][0-9]{0,18}$/.test(after))
    )
      throw new RpcException('Invalid scan cursor');
    return this.withActiveDirectoryAuthority((manager) =>
      manager.getRepository(CommunityDirectoryChange).find({
        select: {
          revision: true,
          communityId: true,
          sourceEpoch: true,
          eventNonce: true,
        },
        where: after ? { revision: MoreThan(after) } : {},
        order: { revision: 'ASC' },
        take: 100,
      })
    );
  }

  /** Live, bounded census page. This is not a consistent snapshot or a change log. */
  async findDirectoryCensus(
    expectedSourceEpoch: string,
    cursor?: string,
    requestedLimit = 100,
    recovery = false
  ): Promise<{
    communities: Pick<Community, 'id'>[];
    nextCursor: string | null;
  }> {
    if (
      cursor !== undefined &&
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        cursor
      )
    ) {
      throw new RpcException('Invalid census cursor');
    }
    if (!Number.isInteger(requestedLimit) || requestedLimit < 1)
      throw new RpcException('Invalid census limit');
    const limit = Math.min(requestedLimit, 200);
    return this.withDirectoryEpoch(
      expectedSourceEpoch,
      async (manager) => {
        const query = manager
          .getRepository(Community)
          .createQueryBuilder('community')
          .select(['community.id'])
          .where(
            'community."appScope" = :scope AND community."isPrivate" = false',
            { scope: 'local-hub' }
          )
          .andWhere('community."localityType" IN (:...types)', {
            types: ['city', 'town'],
          })
          .andWhere('community."mergedIntoId" IS NULL')
          .andWhere('community."adminArea" IS DISTINCT FROM :fixtureArea', {
            fixtureArea: 'Development fixture',
          });
        if (cursor) query.andWhere('community.id > :cursor', { cursor });
        const rows = await query
          .orderBy('community.id', 'ASC')
          .take(limit + 1)
          .getMany();
        const communities = rows.slice(0, limit);
        return {
          communities,
          nextCursor:
            rows.length > limit ? communities[communities.length - 1].id : null,
        };
      },
      recovery
    );
  }

  async recoveryDirectorySnapshot(
    id: string,
    expectedSourceEpoch: string
  ): Promise<Community | null> {
    return this.directorySnapshot(id, expectedSourceEpoch, true);
  }

  async recoveryDirectoryCensus(
    expectedSourceEpoch: string,
    cursor?: string,
    limit?: number
  ) {
    return this.findDirectoryCensus(expectedSourceEpoch, cursor, limit, true);
  }

  async findDirectoryEligible(id: string): Promise<{ id: string } | null> {
    return this.withActiveDirectoryAuthority(async (manager) => {
      const community = await manager.getRepository(Community).findOne({
        where: {
          id,
          appScope: 'local-hub',
          isPrivate: false,
          mergedIntoId: IsNull(),
        },
        select: { id: true, localityType: true, adminArea: true },
      });
      if (
        !community ||
        community.adminArea === 'Development fixture' ||
        (community.localityType !== 'city' && community.localityType !== 'town')
      )
        return null;
      return { id: community.id };
    });
  }

  async findOne(
    id: string,
    requestingProfileId?: string
  ): Promise<Community | null> {
    const community = await this.communityRepo.findOne({ where: { id } });
    if (community) {
      return await this.addMemberInfo(community, requestingProfileId);
    }
    return null;
  }

  async findAll(
    searchDto: SearchCommunityDto,
    appScope: string,
    requestingProfileId?: string
  ): Promise<Community[]> {
    const where: any = { appScope };

    if (searchDto.name) {
      where.name = ILike(`%${searchDto.name}%`);
    }
    if (searchDto.ownerId) {
      where.ownerId = searchDto.ownerId;
    }
    if (searchDto.isPrivate !== undefined) {
      where.isPrivate = searchDto.isPrivate;
    }
    if (searchDto.joinPolicy) {
      where.joinPolicy = searchDto.joinPolicy;
    }

    const communities = await this.communityRepo.find({
      where,
      take: 50,
    });

    const communitiesWithMembers = await Promise.all(
      communities.map((community) =>
        this.addMemberInfo(community, requestingProfileId)
      )
    );

    return communitiesWithMembers;
  }

  async getTopActive(
    limit: number,
    appScope: string,
    requestingProfileId?: string
  ): Promise<Community[]> {
    const communities = await this.communityRepo.find({
      where: { appScope },
      order: { memberCount: 'DESC' },
      take: limit,
    });

    const communitiesWithMembers = await Promise.all(
      communities.map((community) =>
        this.addMemberInfo(community, requestingProfileId)
      )
    );

    return communitiesWithMembers;
  }

  private async addMemberInfo(
    community: Community,
    requestingProfileId?: string
  ): Promise<Community> {
    const members = await this.memberRepo.find({
      where: {
        communityId: community.id,
        status: CommunityMembershipStatus.APPROVED,
      },
    });

    const visibleMembers =
      community.isPrivate &&
      !members.some((member) => member.profileId === requestingProfileId)
        ? []
        : members;
    if (community.isPrivate && visibleMembers.length === 0)
      delete (community as any).chatRoomId;
    (community as any).memberIds = visibleMembers.map((m) => m.profileId);
    (community as any).memberUserIds = visibleMembers.map((m) => m.userId);
    (community as any).ownerIds = [
      community.ownerId,
      ...visibleMembers
        .filter(
          (m) =>
            m.role === CommunityMemberRole.OWNER ||
            m.role === CommunityMemberRole.ADMIN ||
            m.role === CommunityMemberRole.MODERATOR
        )
        .map((m) => m.userId),
    ];

    return community;
  }

  async update(
    id: string,
    dto: UpdateCommunityDto,
    userId: string
  ): Promise<Community> {
    const community = await this.findOne(id);
    if (!community) {
      throw new RpcException('Community not found');
    }

    const member = await this.getMember(id, userId);
    const isOwner = member?.role === CommunityMemberRole.OWNER;
    const isAdmin = member?.role === CommunityMemberRole.ADMIN;

    // System communities can be managed by ADMIN or OWNER role members
    if (community.isSystemCommunity) {
      if (!member || !(isOwner || isAdmin)) {
        throw new RpcException('Only admins can update a system community');
      }
    } else {
      if (!member || !isOwner) {
        throw new RpcException('Only the owner can update the community');
      }
    }

    if (dto.name) {
      const existing = await this.communityRepo.findOne({
        where: { name: dto.name, appScope: community.appScope },
      });
      if (existing && existing.id !== id) {
        throw new RpcException('Community with this name already exists');
      }
      community.name = dto.name;
    }

    if (dto.slug) {
      const slugConflict = await this.communityRepo.findOne({
        where: { slug: dto.slug },
      });
      if (slugConflict && slugConflict.id !== id) {
        throw new RpcException('A community with this slug already exists');
      }
      const formerConflict = await this.communityRepo.findOne({
        where: { formerSlugs: ArrayContains([dto.slug]) },
      });
      if (formerConflict && formerConflict.id !== id) {
        throw new RpcException('A community with this slug already exists');
      }
      community.slug = dto.slug;
    }

    if (dto.description !== undefined) {
      community.description = dto.description;
    }
    if (dto.localityType !== undefined) {
      community.localityType = dto.localityType;
    }
    if (dto.countryCode !== undefined) {
      community.countryCode = dto.countryCode;
    }
    if (dto.adminArea !== undefined) {
      community.adminArea = dto.adminArea;
    }
    if (dto.city !== undefined) {
      community.city = dto.city;
    }
    if (dto.lat !== undefined) {
      community.lat = dto.lat;
    }
    if (dto.lng !== undefined) {
      community.lng = dto.lng;
    }
    if (dto.population !== undefined) {
      community.population = dto.population;
    }
    if (dto.highlights !== undefined) {
      community.highlights = dto.highlights;
    }
    if (dto.imageUrl !== undefined) {
      community.imageUrl = dto.imageUrl;
    }
    if (dto.timezone !== undefined) {
      community.timezone = dto.timezone;
    }
    if (dto.parentId !== undefined) {
      community.parentId = dto.parentId;
    }
    if (dto.isPrivate !== undefined) {
      community.isPrivate = dto.isPrivate;
    }
    if (dto.joinPolicy) {
      community.joinPolicy = dto.joinPolicy;
    }
    if (dto.tags) {
      community.tags = dto.tags.map((name, index) => ({
        id: `${Date.now()}-${index}`,
        name,
      }));
    }

    // Persist only fields supplied by this update. The entity was read before the
    // transaction, so saving it wholesale can restore stale privacy/locality data.
    const fields = [
      'name',
      'slug',
      'description',
      'localityType',
      'countryCode',
      'adminArea',
      'city',
      'lat',
      'lng',
      'population',
      'highlights',
      'imageUrl',
      'timezone',
      'parentId',
      'isPrivate',
      'joinPolicy',
      'tags',
    ] as const;
    const patch: Partial<Community> = { id: community.id };
    for (const field of fields) {
      if (
        dto[field] === undefined ||
        ((field === 'name' || field === 'slug' || field === 'joinPolicy') &&
          !dto[field])
      )
        continue;
      (patch as any)[field] = community[field];
    }
    const saved = await saveCommunityWithDirectoryChange(
      this.communityRepo,
      patch as Community
    );
    return Object.assign(community, saved);
  }

  async delete(id: string, userId: string): Promise<void> {
    const community = await this.findOne(id);
    if (!community) {
      throw new RpcException('Community not found');
    }

    if (community.isSystemCommunity) {
      const member = await this.getMember(id, userId);
      if (
        !member ||
        ![CommunityMemberRole.OWNER, CommunityMemberRole.ADMIN].includes(
          member.role
        )
      ) {
        throw new RpcException('Only admins can delete a system community');
      }
    } else if (community.ownerId !== userId) {
      throw new RpcException('Only the owner can delete the community');
    }

    await this.communityRepo.manager.transaction(async (manager) => {
      await lockCommunityDirectoryWrite(manager);
      await manager.remove(Community, community);
      await recordCommunityChange(manager, id, 'deleted');
    });
  }

  async join(
    dto: JoinCommunityDto,
    userId: string,
    profileId: string
  ): Promise<CommunityMember> {
    const community = await this.findOne(dto.communityId);
    if (!community) {
      throw new RpcException('Community not found');
    }

    const existingMember = await this.getMember(dto.communityId, userId);
    if (existingMember) {
      if (
        existingMember.status === CommunityMembershipStatus.SUSPENDED ||
        existingMember.status === CommunityMembershipStatus.REVOKED ||
        existingMember.status === CommunityMembershipStatus.REJECTED
      ) {
        throw new RpcException(
          'This membership relationship cannot join the community'
        );
      }
      if (existingMember.status === CommunityMembershipStatus.APPROVED) {
        return existingMember;
      }
      if (existingMember.status === CommunityMembershipStatus.PENDING) {
        return existingMember;
      }
    }

    const existingInvite = await this.inviteRepo.findOne({
      where: {
        communityId: dto.communityId,
        inviteeId: userId,
        status: CommunityMembershipStatus.PENDING,
      },
    });

    let status: CommunityMembershipStatus;
    if (existingInvite) {
      existingInvite.status = CommunityMembershipStatus.APPROVED;
      await this.inviteRepo.save(existingInvite);
      status = CommunityMembershipStatus.APPROVED;
    } else if (community.joinPolicy === 'public' && !community.isPrivate) {
      // A private community never auto-approves, whatever its join policy
      // says: approval is what keeps its posts with its members.
      status = CommunityMembershipStatus.APPROVED;
    } else {
      status = CommunityMembershipStatus.PENDING;
    }

    const member = this.memberRepo.create({
      communityId: dto.communityId,
      userId,
      profileId,
      role: CommunityMemberRole.MEMBER,
      status,
    });

    const saved = await this.memberRepo.save(member);

    if (status === CommunityMembershipStatus.APPROVED) {
      community.memberCount += 1;
      await this.communityRepo.save({
        id: community.id,
        memberCount: community.memberCount,
      });
    }

    return saved;
  }

  async leave(communityId: string, userId: string): Promise<void> {
    const member = await this.getMember(communityId, userId);
    if (!member) {
      throw new RpcException('Not a member of this community');
    }

    if (member.role === CommunityMemberRole.OWNER) {
      throw new RpcException(
        'Owner cannot leave the community. Transfer ownership or delete instead.'
      );
    }

    await this.memberRepo.remove(member);

    const community = await this.findOne(communityId);
    if (community && community.memberCount > 0) {
      community.memberCount -= 1;
      await this.communityRepo.save({
        id: community.id,
        memberCount: community.memberCount,
      });
    }
  }

  async getChatMemberships(profileId: string): Promise<string[]> {
    const members = await this.memberRepo.find({
      where: { profileId, status: CommunityMembershipStatus.APPROVED },
    });
    return members.map((member) => member.communityId);
  }

  async getVisibleMembers(
    communityId: string,
    requestingProfileId?: string
  ): Promise<CommunityMember[]> {
    const community = await this.findOne(communityId);
    if (!community)
      throw new RpcException({
        statusCode: 404,
        message: 'Community not found',
      });
    const members = await this.getMembers(communityId);
    if (
      community.isPrivate &&
      !members.some((m) => m.profileId === requestingProfileId)
    ) {
      throw new RpcException({
        statusCode: 403,
        message: 'Community membership is required',
      });
    }
    return members;
  }

  async assertChatMembership(
    communityId: string,
    requestingProfileId: string
  ): Promise<void> {
    const members = await this.getMembers(communityId);
    if (!members.some((m) => m.profileId === requestingProfileId))
      throw new RpcException({
        statusCode: 403,
        message: 'Approved community membership is required',
      });
  }

  async getMembers(communityId: string): Promise<CommunityMember[]> {
    return await this.memberRepo.find({
      where: { communityId, status: CommunityMembershipStatus.APPROVED },
    });
  }

  async getUserCommunities(
    userId: string,
    appScope: string
  ): Promise<Community[]> {
    const members = await this.memberRepo.find({
      where: { userId, status: CommunityMembershipStatus.APPROVED },
      relations: ['community'],
    });
    return members
      .filter((m) => m.community.appScope === appScope)
      .map((m) => m.community);
  }

  async getCommunitiesByProfileId(
    profileId: string,
    appScope: string
  ): Promise<Community[]> {
    const members = await this.memberRepo.find({
      where: { profileId, status: CommunityMembershipStatus.APPROVED },
      relations: ['community'],
    });
    return members
      .filter((m) => m.community.appScope === appScope)
      .map((m) => m.community);
  }

  async getMember(
    communityId: string,
    userId: string
  ): Promise<CommunityMember | null> {
    // TypeORM drops `undefined` from a where clause, so a missing id would
    // match an arbitrary member of the community (often its owner) and pass
    // every authority check built on this lookup.
    if (!communityId || !userId) {
      return null;
    }
    return await this.memberRepo.findOne({ where: { communityId, userId } });
  }

  async isMember(communityId: string, userId: string): Promise<boolean> {
    const member = await this.getMember(communityId, userId);
    return member?.status === CommunityMembershipStatus.APPROVED;
  }

  async hasPermission(
    communityId: string,
    userId: string,
    requiredRoles: CommunityMemberRole[]
  ): Promise<boolean> {
    const member = await this.getMember(communityId, userId);
    if (!member || member.status !== CommunityMembershipStatus.APPROVED) {
      return false;
    }
    return requiredRoles.includes(member.role);
  }

  async invite(
    dto: InviteToCommunityDto,
    inviterId: string
  ): Promise<CommunityInvite> {
    const community = await this.findOne(dto.communityId);
    if (!community) {
      throw new RpcException('Community not found');
    }

    const inviterMember = await this.getMember(dto.communityId, inviterId);
    if (
      !inviterMember ||
      ![
        CommunityMemberRole.OWNER,
        CommunityMemberRole.ADMIN,
        CommunityMemberRole.MODERATOR,
      ].includes(inviterMember.role)
    ) {
      throw new RpcException('Only admins can invite users');
    }

    const existingMember = await this.getMember(
      dto.communityId,
      dto.inviteeUserId
    );
    if (existingMember) {
      throw new RpcException('User is already a member');
    }

    const existingInvite = await this.inviteRepo.findOne({
      where: { communityId: dto.communityId, inviteeId: dto.inviteeUserId },
    });

    if (existingInvite) {
      if (existingInvite.status === CommunityMembershipStatus.PENDING) {
        throw new RpcException('Invite already pending');
      }
      existingInvite.status = CommunityMembershipStatus.PENDING;
      existingInvite.inviterId = inviterId;
      return sanitizeInvite(await this.inviteRepo.save(existingInvite));
    }

    const invite = this.inviteRepo.create({
      communityId: dto.communityId,
      inviterId,
      inviteeId: dto.inviteeUserId,
      status: CommunityMembershipStatus.PENDING,
    });

    return sanitizeInvite(await this.inviteRepo.save(invite));
  }

  /**
   * Token-based invitation addressed to an email. When `inviteeUserId` is
   * provided (the address belongs to an existing user) the invite is also
   * visible in-app; otherwise it is claimable only via the emailed token.
   * The token is returned only here so the caller can build the link.
   */
  async inviteByEmail(
    dto: { communityId: string; email: string; inviteeUserId?: string },
    inviterId: string
  ): Promise<CommunityInvite> {
    const community = await this.findOne(dto.communityId);
    if (!community) {
      throw new RpcException('Community not found');
    }

    const inviterMember = await this.getMember(dto.communityId, inviterId);
    if (
      !inviterMember ||
      ![
        CommunityMemberRole.OWNER,
        CommunityMemberRole.ADMIN,
        CommunityMemberRole.MODERATOR,
      ].includes(inviterMember.role)
    ) {
      throw new RpcException('Only admins can invite users');
    }

    const email = dto.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new RpcException('Invalid email address');
    }

    if (dto.inviteeUserId) {
      const existingMember = await this.getMember(
        dto.communityId,
        dto.inviteeUserId
      );
      if (existingMember) {
        throw new RpcException('User is already a member');
      }
      const existingUserInvite = await this.inviteRepo.findOne({
        where: { communityId: dto.communityId, inviteeId: dto.inviteeUserId },
      });
      if (
        existingUserInvite &&
        existingUserInvite.status === CommunityMembershipStatus.PENDING
      ) {
        throw new RpcException('Invite already pending');
      }
    }

    const existingEmailInvite = await this.inviteRepo.findOne({
      where: {
        communityId: dto.communityId,
        inviteeEmail: email,
        status: CommunityMembershipStatus.PENDING,
      },
    });
    if (existingEmailInvite) {
      throw new RpcException('Invite already pending');
    }

    const invite = this.inviteRepo.create({
      communityId: dto.communityId,
      inviterId,
      inviteeId: dto.inviteeUserId ?? null,
      inviteeEmail: email,
      token: randomUUID(),
      status: CommunityMembershipStatus.PENDING,
      expiresAt: new Date(Date.now() + COMMUNITY_INVITE_TTL_MS),
    });

    return await this.inviteRepo.save(invite);
  }

  /**
   * Claim an email invitation via its single-use token. Binds a previously
   * anonymous invite to the claiming user and grants membership, mirroring
   * the auto-approve behaviour of `join` for user invites. Idempotent for
   * the same user.
   */
  async acceptInviteByToken(
    token: string,
    userId: string,
    profileId: string
  ): Promise<{ invite: CommunityInvite; community: Community }> {
    const invite = await this.inviteRepo.findOne({ where: { token } });
    if (!invite || invite.status !== CommunityMembershipStatus.PENDING) {
      throw new RpcException({
        statusCode: 404,
        message: 'Invitation not found or already used',
      });
    }
    if (invite.expiresAt && invite.expiresAt.getTime() < Date.now()) {
      throw new RpcException({
        statusCode: 404,
        message: 'Invitation has expired',
      });
    }
    if (invite.inviteeId && invite.inviteeId !== userId) {
      throw new RpcException({
        statusCode: 403,
        message: 'This invitation was addressed to someone else',
      });
    }

    const community = await this.findOne(invite.communityId);
    if (!community) {
      throw new RpcException('Community not found');
    }

    invite.inviteeId = userId;
    invite.status = CommunityMembershipStatus.APPROVED;
    const saved = await this.inviteRepo.save(invite);

    const existingMember = await this.getMember(invite.communityId, userId);
    if (existingMember) {
      if (existingMember.status !== CommunityMembershipStatus.APPROVED) {
        existingMember.status = CommunityMembershipStatus.APPROVED;
        await this.memberRepo.save(existingMember);
        community.memberCount += 1;
        await this.communityRepo.save({
          id: community.id,
          memberCount: community.memberCount,
        });
      }
    } else {
      const member = this.memberRepo.create({
        communityId: invite.communityId,
        userId,
        profileId,
        role: CommunityMemberRole.MEMBER,
        status: CommunityMembershipStatus.APPROVED,
      });
      await this.memberRepo.save(member);
      community.memberCount += 1;
      await this.communityRepo.save({
        id: community.id,
        memberCount: community.memberCount,
      });
    }

    const { token: _token, ...sanitized } = saved;
    return { invite: sanitized as CommunityInvite, community };
  }

  /** Public preview of an invitation for the invitation landing page. */
  async findInvitePreview(token: string): Promise<{
    communityId: string;
    communityName: string;
    communitySlug: string | null;
    expiresAt: string | null;
  } | null> {
    const invite = await this.inviteRepo.findOne({ where: { token } });
    if (!invite || invite.status !== CommunityMembershipStatus.PENDING) {
      return null;
    }
    if (invite.expiresAt && invite.expiresAt.getTime() < Date.now()) {
      return null;
    }
    const community = await this.findOne(invite.communityId);
    if (!community) {
      return null;
    }
    return {
      communityId: community.id,
      communityName: community.name,
      communitySlug: community.slug ?? null,
      expiresAt: invite.expiresAt ? invite.expiresAt.toISOString() : null,
    };
  }

  async cancelInvite(inviteId: string, userId: string): Promise<void> {
    const invite = await this.inviteRepo.findOne({ where: { id: inviteId } });
    if (!invite) {
      throw new RpcException('Invite not found');
    }

    const community = await this.findOne(invite.communityId);
    if (!community) {
      throw new RpcException('Community not found');
    }
    if (community.ownerId !== userId) {
      const member = await this.getMember(invite.communityId, userId);
      if (
        !member ||
        ![
          CommunityMemberRole.OWNER,
          CommunityMemberRole.ADMIN,
          CommunityMemberRole.MODERATOR,
        ].includes(member.role)
      ) {
        throw new RpcException('Only admins can cancel invites');
      }
    }

    await this.inviteRepo.remove(invite);
  }

  async findMember(memberId: string): Promise<CommunityMember | null> {
    return this.memberRepo.findOne({ where: { id: memberId } });
  }

  async findInvite(inviteId: string): Promise<CommunityInvite | null> {
    const invite = await this.inviteRepo.findOne({ where: { id: inviteId } });
    return invite ? sanitizeInvite(invite) : null;
  }

  async getPendingInvites(
    communityId: string,
    userId: string
  ): Promise<CommunityInvite[]> {
    const community = await this.findOne(communityId);
    if (!community) {
      throw new RpcException('Community not found');
    }

    const member = await this.getMember(communityId, userId);
    if (!member || member.status !== CommunityMembershipStatus.APPROVED) {
      throw new RpcException('Only members can view invites');
    }

    return (
      await this.inviteRepo.find({
        where: { communityId, status: CommunityMembershipStatus.PENDING },
      })
    ).map(sanitizeInvite);
  }

  async getPendingJoinRequests(
    communityId: string,
    userId: string
  ): Promise<CommunityMember[]> {
    const community = await this.findOne(communityId);
    if (!community) {
      throw new RpcException('Community not found');
    }

    const member = await this.getMember(communityId, userId);
    if (
      !member ||
      ![
        CommunityMemberRole.OWNER,
        CommunityMemberRole.ADMIN,
        CommunityMemberRole.MODERATOR,
      ].includes(member.role)
    ) {
      throw new RpcException('Only admins can view join requests');
    }

    return await this.memberRepo.find({
      where: { communityId, status: CommunityMembershipStatus.PENDING },
    });
  }

  async approveMember(
    memberId: string,
    approverId: string
  ): Promise<CommunityMember> {
    const member = await this.memberRepo.findOne({ where: { id: memberId } });
    if (!member) {
      throw new RpcException('Member not found');
    }

    const community = await this.findOne(member.communityId);
    if (!community) {
      throw new RpcException('Community not found');
    }

    const approver = await this.getMember(member.communityId, approverId);
    if (
      !approver ||
      ![
        CommunityMemberRole.OWNER,
        CommunityMemberRole.ADMIN,
        CommunityMemberRole.MODERATOR,
      ].includes(approver.role)
    ) {
      throw new RpcException('Only admins can approve members');
    }

    member.status = CommunityMembershipStatus.APPROVED;
    const saved = await this.memberRepo.save(member);

    community.memberCount += 1;
    await this.communityRepo.save({
      id: community.id,
      memberCount: community.memberCount,
    });

    return saved;
  }

  async rejectMember(memberId: string, rejecterId: string): Promise<void> {
    const member = await this.memberRepo.findOne({ where: { id: memberId } });
    if (!member) {
      throw new RpcException('Member not found');
    }

    const community = await this.findOne(member.communityId);
    if (!community) {
      throw new RpcException('Community not found');
    }

    const rejecter = await this.getMember(member.communityId, rejecterId);
    if (
      !rejecter ||
      ![
        CommunityMemberRole.OWNER,
        CommunityMemberRole.ADMIN,
        CommunityMemberRole.MODERATOR,
      ].includes(rejecter.role)
    ) {
      throw new RpcException('Only admins can reject members');
    }

    await this.memberRepo.remove(member);
  }

  async removeMember(memberId: string, removerId: string): Promise<void> {
    const member = await this.memberRepo.findOne({ where: { id: memberId } });
    if (!member) {
      throw new RpcException('Member not found');
    }

    const community = await this.findOne(member.communityId);
    if (!community) {
      throw new RpcException('Community not found');
    }

    const remover = await this.getMember(member.communityId, removerId);
    if (!remover) {
      throw new RpcException('Not a member');
    }

    if (member.role === CommunityMemberRole.OWNER) {
      throw new RpcException('Cannot remove the owner');
    }
    if (
      remover.role === CommunityMemberRole.MODERATOR &&
      member.role !== CommunityMemberRole.MEMBER
    ) {
      throw new RpcException('Moderators can only remove regular members');
    }

    if (
      remover.role === CommunityMemberRole.ADMIN &&
      member.role === CommunityMemberRole.ADMIN &&
      removerId !== community.ownerId
    ) {
      throw new RpcException('Only the owner can remove other admins');
    }

    if (remover.role === CommunityMemberRole.MEMBER) {
      throw new RpcException('Members cannot remove other members');
    }
    if (community.managerProfileId === member.profileId) {
      throw new RpcException('Cannot remove the appointed community manager');
    }

    if (member.status === undefined) {
      await this.memberRepo.remove(member);
      if (community.memberCount > 0) {
        community.memberCount -= 1;
        await this.communityRepo.save({
          id: community.id,
          memberCount: community.memberCount,
        });
      }
      return;
    }

    const from = communityMembershipStatusToLifecycleState(member.status);
    const transition = resolveMembershipLifecycleTransition(
      from,
      'revoke',
      remover.role === CommunityMemberRole.OWNER ? 'owner' : 'moderator'
    );
    if (!transition) {
      throw new RpcException(
        `Cannot revoke a member with ${from} membership status`
      );
    }
    if (!transition.changed) {
      return;
    }
    member.status = lifecycleStateToCommunityMembershipStatus(transition.to);
    await this.memberRepo.save(member);
    if (transition.requiresAudit) {
      await this.recordMembershipAudit({
        workspaceId: member.communityId,
        subjectId: member.profileId,
        actorId: removerId,
        actor:
          remover.role === CommunityMemberRole.OWNER ? 'owner' : 'moderator',
        action: 'revoke',
        from: transition.from,
        to: transition.to,
      });
    }
  }

  async suspendMember(
    memberId: string,
    suspenderId: string
  ): Promise<CommunityMember> {
    return this.transitionMember(memberId, suspenderId, 'suspend');
  }

  async reactivateMember(
    memberId: string,
    reactivatorId: string
  ): Promise<CommunityMember> {
    return this.transitionMember(memberId, reactivatorId, 'activate');
  }

  async getMembershipAudit(
    communityId: string,
    requesterId: string,
    subjectId?: string
  ): Promise<CommunityMembershipAuditEvent[]> {
    const community = await this.communityRepo.findOne({
      where: { id: communityId },
    });
    if (!community) {
      throw new RpcException('Community not found');
    }
    if (community.ownerId !== requesterId) {
      const requester = await this.getMember(communityId, requesterId);
      if (
        !requester ||
        ![CommunityMemberRole.ADMIN, CommunityMemberRole.MODERATOR].includes(
          requester.role
        )
      ) {
        throw new RpcException(
          'Only community moderators can view membership audit'
        );
      }
    }
    return this.membershipAuditRepo.find({
      where: subjectId
        ? { workspaceId: communityId, subjectId }
        : { workspaceId: communityId },
      order: { createdAt: 'DESC' },
    });
  }

  private async transitionMember(
    memberId: string,
    actorId: string,
    action: 'suspend' | 'activate'
  ): Promise<CommunityMember> {
    const member = await this.memberRepo.findOne({ where: { id: memberId } });
    if (!member) {
      throw new RpcException('Member not found');
    }
    const actor = await this.getMember(member.communityId, actorId);
    if (
      !actor ||
      ![
        CommunityMemberRole.OWNER,
        CommunityMemberRole.ADMIN,
        CommunityMemberRole.MODERATOR,
      ].includes(actor.role)
    ) {
      throw new RpcException(
        'Only community moderators can change membership status'
      );
    }
    if (member.role === CommunityMemberRole.OWNER) {
      throw new RpcException('Cannot change the owner membership status');
    }

    const community = await this.communityRepo.findOne({
      where: { id: member.communityId },
    });
    if (!community) {
      throw new RpcException('Community not found');
    }
    if (community.managerProfileId === member.profileId) {
      throw new RpcException(
        'Cannot change the appointed manager membership status'
      );
    }

    const from = communityMembershipStatusToLifecycleState(member.status);
    const transition = resolveMembershipLifecycleTransition(
      from,
      action,
      actor.role === CommunityMemberRole.OWNER ? 'owner' : 'moderator'
    );
    if (!transition) {
      throw new RpcException(
        `Cannot ${action} a member with ${from} membership status`
      );
    }
    member.status = lifecycleStateToCommunityMembershipStatus(transition.to);
    const saved = await this.memberRepo.save(member);
    if (transition.requiresAudit) {
      await this.recordMembershipAudit({
        workspaceId: member.communityId,
        subjectId: member.profileId,
        actorId,
        actor: actor.role === CommunityMemberRole.OWNER ? 'owner' : 'moderator',
        action,
        from: transition.from,
        to: transition.to,
      });
    }
    return saved;
  }

  private async recordMembershipAudit(
    event: CommunityMembershipAuditEvent
  ): Promise<void> {
    await this.membershipAuditRepo.save(this.membershipAuditRepo.create(event));
  }

  async getUserInvites(userId: string): Promise<CommunityInvite[]> {
    return await this.inviteRepo.find({
      where: { inviteeId: userId, status: CommunityMembershipStatus.PENDING },
    });
  }

  async getCommunityChatRoom(
    communityId: string
  ): Promise<{ id: string } | null> {
    const community = await this.communityRepo.findOne({
      where: { id: communityId },
    });
    if (!community || !community.chatRoomId) {
      return null;
    }
    return { id: community.chatRoomId };
  }

  async setCommunityChatRoom(
    communityId: string,
    chatRoomId: string,
    requesterId: string
  ): Promise<void> {
    const community = await this.communityRepo.findOne({
      where: { id: communityId },
    });
    if (!community) {
      throw new RpcException('Community not found');
    }
    if (!requesterId || community.ownerId !== requesterId) {
      const member = await this.getMember(communityId, requesterId);
      if (
        !member ||
        ![CommunityMemberRole.OWNER, CommunityMemberRole.ADMIN].includes(
          member.role
        )
      ) {
        throw new RpcException(
          'Only community admins can change the community chat room'
        );
      }
    }
    await this.communityRepo.update(communityId, { chatRoomId });
  }

  async updateMemberRole(
    memberId: string,
    newRole: CommunityMemberRole,
    requesterId: string
  ): Promise<CommunityMember> {
    const member = await this.memberRepo.findOne({ where: { id: memberId } });
    if (!member) {
      throw new RpcException('Member not found');
    }

    if (member.role === CommunityMemberRole.OWNER) {
      throw new RpcException('Cannot change the owner role');
    }

    const community = await this.findOne(member.communityId);
    if (!community) {
      throw new RpcException('Community not found');
    }

    const requester = await this.getMember(member.communityId, requesterId);
    if (!requester) {
      throw new RpcException('Not a member of this community');
    }

    if (requester.role !== CommunityMemberRole.OWNER) {
      if (requester.role === CommunityMemberRole.ADMIN) {
        if (newRole === CommunityMemberRole.OWNER) {
          throw new RpcException('Only the owner can assign owner role');
        }
        if (
          member.role === CommunityMemberRole.ADMIN &&
          requesterId !== community.ownerId
        ) {
          throw new RpcException('Only the owner can change admin roles');
        }
      } else if (requester.role === CommunityMemberRole.MODERATOR) {
        throw new RpcException('Moderators cannot change member roles');
      } else {
        throw new RpcException('Members cannot change member roles');
      }
    }

    member.role = newRole;
    return await this.memberRepo.save(member);
  }

  async getCommunityManager(
    communityId: string
  ): Promise<{ userId: string; profileId: string } | null> {
    const community = await this.communityRepo.findOne({
      where: { id: communityId },
    });
    if (!community || !community.managerId) {
      return null;
    }
    return {
      userId: community.managerId,
      profileId: community.managerProfileId || '',
    };
  }

  async getActiveElection(
    communityId: string
  ): Promise<CommunityElection | null> {
    const election = await this.electionRepo.findOne({
      where: { communityId, status: 'open' },
      relations: ['candidates'],
    });
    return election;
  }

  async startElection(
    communityId: string,
    initiatedBy: string,
    endsAt?: Date
  ): Promise<CommunityElection> {
    const existingOpen = await this.electionRepo.findOne({
      where: { communityId, status: 'open' },
    });
    if (existingOpen) {
      throw new RpcException('An election is already in progress');
    }

    const community = await this.findOne(communityId);
    if (!community) {
      throw new RpcException('Community not found');
    }

    const member = await this.getMember(communityId, initiatedBy);
    if (!member) {
      throw new RpcException('Only community members can start an election');
    }

    if (
      community.ownerId !== initiatedBy &&
      member.role !== CommunityMemberRole.OWNER &&
      member.role !== CommunityMemberRole.ADMIN &&
      member.role !== CommunityMemberRole.MODERATOR
    ) {
      throw new RpcException('Only community admins can start an election');
    }

    const election = this.electionRepo.create({
      communityId,
      status: 'open',
      endsAt: endsAt || null,
      initiatedBy,
    });

    return await this.electionRepo.save(election);
  }

  async nominateForElection(
    communityId: string,
    userId: string,
    profileId: string
  ): Promise<ElectionCandidate> {
    const election = await this.electionRepo.findOne({
      where: { communityId, status: 'open' },
    });
    if (!election) {
      throw new RpcException('No open election found');
    }

    const existingCandidate = await this.candidateRepo.findOne({
      where: { electionId: election.id, userId },
    });
    if (existingCandidate) {
      throw new RpcException('Already nominated');
    }

    const candidate = this.candidateRepo.create({
      electionId: election.id,
      userId,
      profileId,
      voteCount: 0,
      isWithdrawn: false,
    });

    return await this.candidateRepo.save(candidate);
  }

  async voteInElection(
    communityId: string,
    voterId: string,
    voterProfileId: string,
    candidateId: string
  ): Promise<CommunityElection> {
    const election = await this.electionRepo.findOne({
      where: { communityId, status: 'open' },
      relations: ['candidates'],
    });
    if (!election) {
      throw new RpcException('No open election found');
    }

    const member = await this.getMember(communityId, voterId);
    if (!member || member.status !== CommunityMembershipStatus.APPROVED) {
      throw new RpcException('Only community members can vote');
    }

    const candidate = election.candidates.find((c) => c.id === candidateId);
    if (!candidate || candidate.isWithdrawn) {
      throw new RpcException('Candidate not found or withdrawn');
    }

    if (candidate.userId === voterId) {
      throw new RpcException('Cannot vote for yourself');
    }

    const existingVote = await this.voteRepo.findOne({
      where: { electionId: election.id, voterId },
    });
    if (existingVote) {
      throw new RpcException('Already voted in this election');
    }

    const vote = this.voteRepo.create({
      electionId: election.id,
      voterId,
      voterProfileId,
      candidateId,
      candidateUserId: candidate.userId,
    });
    await this.voteRepo.save(vote);

    candidate.voteCount += 1;
    await this.candidateRepo.save(candidate);

    return election;
  }

  async closeElection(
    electionId: string,
    requesterId: string,
    communityId?: string
  ): Promise<CommunityElection> {
    const election = await this.electionRepo.findOne({
      where: { id: electionId },
      relations: ['candidates'],
    });
    if (!election) {
      throw new RpcException('Election not found');
    }
    if (communityId && election.communityId !== communityId) {
      throw new RpcException('Election not found');
    }

    // Same authority as starting an election: the owner, or an admin or
    // moderator of this community. A global permission is not enough.
    const community = await this.findOne(election.communityId);
    if (!community) {
      throw new RpcException('Community not found');
    }
    if (!requesterId || community.ownerId !== requesterId) {
      const member = await this.getMember(election.communityId, requesterId);
      if (
        !member ||
        ![
          CommunityMemberRole.OWNER,
          CommunityMemberRole.ADMIN,
          CommunityMemberRole.MODERATOR,
        ].includes(member.role)
      ) {
        throw new RpcException('Only community admins can close an election');
      }
    }

    if (election.status !== 'open') {
      throw new RpcException('Election is not open');
    }

    let winner: ElectionCandidate | null = null;
    let maxVotes = -1;

    for (const candidate of election.candidates) {
      if (!candidate.isWithdrawn && candidate.voteCount > maxVotes) {
        maxVotes = candidate.voteCount;
        winner = candidate;
      }
    }

    election.status = 'closed';
    if (winner) {
      election.winnerId = winner.userId;
      election.winnerProfileId = winner.profileId;

      await this.communityRepo.update(election.communityId, {
        managerId: winner.userId,
        managerProfileId: winner.profileId,
      });
    }

    return await this.electionRepo.save(election);
  }

  async appointManager(
    communityId: string,
    userId: string,
    profileId: string,
    requesterId: string
  ): Promise<Community> {
    const community = await this.findOne(communityId);
    if (!community) {
      throw new RpcException('Community not found');
    }
    this.assertCanChangeManager(community, requesterId);

    community.managerId = userId;
    community.managerProfileId = profileId;
    await this.communityRepo.save({
      id: community.id,
      managerId: community.managerId,
      managerProfileId: community.managerProfileId,
    });
    return community;
  }

  private assertCanChangeManager(
    community: Pick<Community, 'ownerId'>,
    requesterId: string | undefined
  ): void {
    if (!requesterId || community.ownerId !== requesterId) {
      throw new RpcException('Only the community owner can change its manager');
    }
  }

  async revokeManager(
    communityId: string,
    requesterId: string
  ): Promise<Community> {
    const community = await this.findOne(communityId);
    if (!community) {
      throw new RpcException('Community not found');
    }
    this.assertCanChangeManager(community, requesterId);

    community.managerId = null;
    community.managerProfileId = null;
    await this.communityRepo.save({
      id: community.id,
      managerId: community.managerId,
      managerProfileId: community.managerProfileId,
    });
    return community;
  }

  async withdrawCandidate(
    communityId: string,
    userId: string
  ): Promise<ElectionCandidate> {
    const election = await this.electionRepo.findOne({
      where: { communityId, status: 'open' },
    });
    if (!election) {
      throw new RpcException('No open election found');
    }

    const candidate = await this.candidateRepo.findOne({
      where: { electionId: election.id, userId },
    });
    if (!candidate) {
      throw new RpcException('Candidate not found');
    }

    candidate.isWithdrawn = true;
    return await this.candidateRepo.save(candidate);
  }
}
