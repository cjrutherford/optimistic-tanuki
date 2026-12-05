import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CommunityService } from './community.service';
import { Community } from '../../entities/community.entity';
import {
  CommunityMember,
  CommunityMemberRole,
  CommunityMembershipStatus,
} from '../../entities/community-member.entity';
import { CommunityInvite } from '../../entities/community-invite.entity';
import { CommunityElection } from '../../entities/community-election.entity';
import { ElectionCandidate } from '../../entities/election-candidate.entity';
import { ElectionVote } from '../../entities/election-vote.entity';
import { CommunityMembershipAudit } from '../../entities/community-membership-audit.entity';
import { RpcException } from '@nestjs/microservices';

describe('CommunityService', () => {
  let service: CommunityService;
  let communityRepo: jest.Mocked<Repository<Community>>;
  let memberRepo: jest.Mocked<Repository<CommunityMember>>;
  let inviteRepo: jest.Mocked<Repository<CommunityInvite>>;
  let electionRepo: jest.Mocked<Repository<CommunityElection>>;
  let candidateRepo: jest.Mocked<Repository<ElectionCandidate>>;
  let voteRepo: jest.Mocked<Repository<ElectionVote>>;
  let membershipAuditRepo: jest.Mocked<Repository<CommunityMembershipAudit>>;

  beforeEach(async () => {
    const queryBuilderMock = {
      select: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([]),
    };

    communityRepo = {
      findOne: jest.fn(),
      find: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
      update: jest.fn(),
      remove: jest.fn(),
      createQueryBuilder: jest.fn().mockReturnValue(queryBuilderMock),
    } as any;

    memberRepo = {
      findOne: jest.fn(),
      find: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
      remove: jest.fn(),
    } as any;

    inviteRepo = {
      findOne: jest.fn(),
      find: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
      remove: jest.fn(),
    } as any;

    electionRepo = {
      findOne: jest.fn(),
      find: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
      remove: jest.fn(),
    } as any;

    candidateRepo = {
      findOne: jest.fn(),
      find: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
      remove: jest.fn(),
    } as any;

    voteRepo = {
      findOne: jest.fn(),
      find: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
      remove: jest.fn(),
    } as any;
    membershipAuditRepo = {
      find: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
    } as any;

    (communityRepo as any).manager = {
      transaction: async (fn: (manager: unknown) => Promise<unknown>) =>
        fn({
          queryRunner: { isTransactionActive: true },
          save: (entity: unknown, value: unknown) =>
            entity === Community
              ? communityRepo.save(value as Community)
              : memberRepo.save(value as CommunityMember),
          remove: (_entity: unknown, value: unknown) =>
            communityRepo.remove(value as Community),
          query: jest.fn().mockResolvedValue([]),
          insert: jest.fn().mockResolvedValue(undefined),
        }),
    };

    memberRepo.find.mockResolvedValue([] as any);
    communityRepo.find.mockResolvedValue([] as any);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CommunityService,
        { provide: getRepositoryToken(Community), useValue: communityRepo },
        { provide: getRepositoryToken(CommunityMember), useValue: memberRepo },
        { provide: getRepositoryToken(CommunityInvite), useValue: inviteRepo },
        {
          provide: getRepositoryToken(CommunityElection),
          useValue: electionRepo,
        },
        {
          provide: getRepositoryToken(ElectionCandidate),
          useValue: candidateRepo,
        },
        { provide: getRepositoryToken(ElectionVote), useValue: voteRepo },
        {
          provide: getRepositoryToken(CommunityMembershipAudit),
          useValue: membershipAuditRepo,
        },
      ],
    }).compile();

    service = module.get<CommunityService>(CommunityService);
  });

  describe('create', () => {
    const createDto = {
      name: 'Test Community',
      description: 'A test community',
      createChatRoom: true,
    };

    it('should create a community', async () => {
      communityRepo.findOne.mockResolvedValue(null);
      communityRepo.create.mockReturnValue({
        id: 'community-1',
        name: 'Test Community',
        description: 'A test community',
        ownerId: 'user-1',
        ownerProfileId: 'profile-1',
        appScope: 'social',
        memberCount: 1,
        chatRoomId: null,
      } as any);
      communityRepo.save.mockImplementation((c) => Promise.resolve(c as any));

      memberRepo.create.mockReturnValue({
        communityId: 'community-1',
        userId: 'user-1',
        profileId: 'profile-1',
        role: CommunityMemberRole.OWNER,
        status: CommunityMembershipStatus.APPROVED,
      } as any);
      memberRepo.save.mockResolvedValue({} as any);

      const result = await service.create(
        createDto,
        'user-1',
        'profile-1',
        'social'
      );

      expect(result.name).toBe('Test Community');
      expect(result.chatRoomId).toBeNull();
    });

    it('should throw if community name already exists', async () => {
      communityRepo.findOne.mockResolvedValue({
        id: 'existing-id',
        name: 'Test Community',
      } as any);

      await expect(
        service.create(createDto, 'user-1', 'profile-1')
      ).rejects.toThrow(RpcException);
    });
  });

  describe('findBySlug of a merged locality', () => {
    it('tells the caller which town absorbed it', async () => {
      communityRepo.findOne
        .mockResolvedValueOnce({
          id: 'medina',
          slug: 'medina-tx',
          mergedIntoId: 'bandera',
        } as any)
        .mockResolvedValueOnce({ slug: 'bandera-tx' } as any);
      const found = await service.findBySlug('medina-tx');
      expect((found as any).mergedIntoSlug).toBe('bandera-tx');
      expect(communityRepo.findOne).toHaveBeenLastCalledWith({
        where: { id: 'bandera' },
        select: { slug: true },
      });
    });

    it('adds nothing for a locality that was not merged', async () => {
      communityRepo.findOne.mockResolvedValueOnce({
        id: 'bandera',
        slug: 'bandera-tx',
        mergedIntoId: null,
      } as any);
      const found = await service.findBySlug('bandera-tx');
      expect((found as any).mergedIntoSlug).toBeUndefined();
    });
  });

  describe('findBySlug of a renamed locality', () => {
    it('returns the community with the slug to redirect to', async () => {
      communityRepo.findOne.mockResolvedValueOnce(null).mockResolvedValueOnce({
        id: 'pv',
        slug: 'palm-valley-fl',
        formerSlugs: ['ponte-vedra-beach-fl'],
      } as any);
      const found = await service.findBySlug('ponte-vedra-beach-fl');
      expect((found as any).redirectToSlug).toBe('palm-valley-fl');
    });

    it('returns null when no slug or former slug matches', async () => {
      communityRepo.findOne.mockResolvedValue(null);
      expect(await service.findBySlug('nowhere')).toBeNull();
    });
  });

  describe('join', () => {
    const joinDto = { communityId: 'community-1' };

    it('should add user to community when membership is approved', async () => {
      communityRepo.findOne.mockResolvedValue({
        id: 'community-1',
        name: 'Test Community',
        ownerId: 'user-1',
        joinPolicy: 'public',
        chatRoomId: 'chat-room-123',
        memberCount: 1,
      } as any);
      memberRepo.findOne.mockResolvedValue(null);
      inviteRepo.findOne.mockResolvedValue(null);
      const savedMember = {
        communityId: 'community-1',
        userId: 'user-2',
        profileId: 'profile-2',
        role: CommunityMemberRole.MEMBER,
        status: CommunityMembershipStatus.APPROVED,
      };
      memberRepo.create.mockReturnValue(savedMember as any);
      memberRepo.save.mockResolvedValue(savedMember as any);
      communityRepo.save.mockImplementation((c) => Promise.resolve(c as any));

      const result = await service.join(joinDto, 'user-2', 'profile-2');

      expect(result.status).toBe(CommunityMembershipStatus.APPROVED);
    });

    it('should not add user when membership is pending', async () => {
      communityRepo.findOne.mockResolvedValue({
        id: 'community-1',
        name: 'Test Community',
        joinPolicy: 'approval_required',
        chatRoomId: 'chat-room-123',
        memberCount: 1,
      } as any);
      memberRepo.findOne.mockResolvedValue(null);
      inviteRepo.findOne.mockResolvedValue(null);
      const savedMember = {
        communityId: 'community-1',
        userId: 'user-2',
        profileId: 'profile-2',
        role: CommunityMemberRole.MEMBER,
        status: CommunityMembershipStatus.PENDING,
      };
      memberRepo.create.mockReturnValue(savedMember as any);
      memberRepo.save.mockResolvedValue(savedMember as any);

      const result = await service.join(joinDto, 'user-2', 'profile-2');

      expect(result.status).toBe(CommunityMembershipStatus.PENDING);
    });

    it('holds a join to a private community for approval even when its join policy is public', async () => {
      communityRepo.findOne.mockResolvedValue({
        id: 'community-1',
        name: 'Private Community',
        joinPolicy: 'public',
        isPrivate: true,
        chatRoomId: 'chat-room-123',
        memberCount: 1,
      } as any);
      memberRepo.findOne.mockResolvedValue(null);
      inviteRepo.findOne.mockResolvedValue(null);
      memberRepo.create.mockImplementation((m) => m as any);
      memberRepo.save.mockImplementation((m) => Promise.resolve(m as any));

      const result = await service.join(joinDto, 'user-2', 'profile-2');

      expect(result.status).toBe(CommunityMembershipStatus.PENDING);
      expect(communityRepo.save).not.toHaveBeenCalled();
    });

    it('should return the existing membership if user is already a member', async () => {
      communityRepo.findOne.mockResolvedValue({ id: 'community-1' } as any);
      const existingMember = {
        userId: 'user-2',
        status: CommunityMembershipStatus.APPROVED,
      } as any;
      memberRepo.findOne.mockResolvedValue(existingMember);

      await expect(service.join(joinDto, 'user-2', 'profile-2')).resolves.toBe(
        existingMember
      );
    });
  });

  describe('leave', () => {
    it('should remove user from community', async () => {
      memberRepo.findOne.mockResolvedValue({
        id: 'member-1',
        communityId: 'community-1',
        userId: 'user-2',
        profileId: 'profile-2',
        role: CommunityMemberRole.MEMBER,
      } as any);
      communityRepo.findOne.mockResolvedValue({
        id: 'community-1',
        chatRoomId: 'chat-room-123',
        memberCount: 2,
      } as any);
      memberRepo.remove.mockResolvedValue({} as any);
      communityRepo.save.mockImplementation((c) => Promise.resolve(c as any));

      await service.leave('community-1', 'user-2');

      expect(memberRepo.remove).toHaveBeenCalled();
    });

    it('should throw if owner tries to leave', async () => {
      memberRepo.findOne.mockResolvedValue({
        id: 'member-1',
        communityId: 'community-1',
        userId: 'user-1',
        role: CommunityMemberRole.OWNER,
      } as any);

      await expect(service.leave('community-1', 'user-1')).rejects.toThrow(
        'Owner cannot leave the community'
      );
    });
  });

  describe('getMembers', () => {
    it('should return approved members', async () => {
      const members = [
        {
          id: '1',
          communityId: 'community-1',
          role: CommunityMemberRole.OWNER,
        },
        {
          id: '2',
          communityId: 'community-1',
          role: CommunityMemberRole.MEMBER,
        },
      ];
      memberRepo.find.mockResolvedValue(members as any);

      const result = await service.getMembers('community-1');

      expect(memberRepo.find).toHaveBeenCalledWith({
        where: {
          communityId: 'community-1',
          status: CommunityMembershipStatus.APPROVED,
        },
      });
      expect(result).toHaveLength(2);
    });
  });

  describe('getSubCommunities', () => {
    it('should include direct children and legacy city-linked communities', async () => {
      const rootCommunity = {
        id: 'city-1',
        city: 'Savannah',
        adminArea: 'GA',
        countryCode: 'US',
        appScope: 'local-hub',
        localityType: 'city',
      } as any;
      const directChild = {
        id: 'community-1',
        parentId: 'city-1',
        city: 'Savannah',
        adminArea: 'GA',
        countryCode: 'US',
        localityType: 'neighborhood',
      } as any;
      const legacyCityLinked = {
        id: 'community-2',
        parentId: null,
        city: 'Savannah',
        adminArea: 'GA',
        countryCode: 'US',
        appScope: 'local-hub',
        localityType: 'region',
      } as any;
      const duplicateLocality = {
        id: 'other-city-root',
        parentId: null,
        city: 'Savannah',
        adminArea: 'GA',
        countryCode: 'US',
        appScope: 'local-hub',
        localityType: 'city',
      } as any;

      communityRepo.findOne.mockResolvedValue(rootCommunity);
      communityRepo.find
        .mockResolvedValueOnce([directChild] as any)
        .mockResolvedValueOnce([legacyCityLinked, duplicateLocality] as any);
      (communityRepo as any).manager = {
        transaction: async (fn: (manager: unknown) => Promise<unknown>) =>
          fn({
            save: (entity: unknown, value: unknown) =>
              entity === Community
                ? communityRepo.save(value as Community)
                : memberRepo.save(value as CommunityMember),
            remove: (_entity: unknown, value: unknown) =>
              communityRepo.remove(value as Community),
            query: jest.fn().mockResolvedValue([]),
            insert: jest.fn().mockResolvedValue(undefined),
          }),
      };

      memberRepo.find.mockResolvedValue([] as any);

      const result = await service.getSubCommunities('city-1');

      expect(communityRepo.find).toHaveBeenNthCalledWith(1, {
        where: { parentId: 'city-1' },
        order: { memberCount: 'DESC', name: 'ASC' },
      });
      expect(communityRepo.find).toHaveBeenNthCalledWith(2, {
        where: {
          appScope: 'local-hub',
          city: 'Savannah',
          parentId: null,
        },
        order: { memberCount: 'DESC', name: 'ASC' },
      });
      expect(result.map((community) => community.id)).toEqual([
        'community-1',
        'community-2',
      ]);
    });
  });

  describe('approveMember', () => {
    it('should approve member', async () => {
      const pendingMember = {
        id: 'member-1',
        communityId: 'community-1',
        userId: 'user-2',
        profileId: 'profile-2',
        status: CommunityMembershipStatus.PENDING,
      };
      memberRepo.findOne
        .mockResolvedValueOnce(pendingMember as any)
        .mockResolvedValueOnce({
          id: 'owner-member',
          communityId: 'community-1',
          role: CommunityMemberRole.OWNER,
        } as any);
      communityRepo.findOne.mockResolvedValue({
        id: 'community-1',
        chatRoomId: 'chat-room-123',
        memberCount: 1,
      } as any);
      const approvedMember = {
        ...pendingMember,
        status: CommunityMembershipStatus.APPROVED,
      };
      memberRepo.save.mockResolvedValue(approvedMember as any);
      communityRepo.save.mockImplementation((c) => Promise.resolve(c as any));

      const result = await service.approveMember('member-1', 'user-1');

      expect(result.status).toBe(CommunityMembershipStatus.APPROVED);
    });
  });

  describe('rejectMember', () => {
    it('should reject and remove pending member', async () => {
      memberRepo.findOne
        .mockResolvedValueOnce({
          id: 'member-1',
          communityId: 'community-1',
          userId: 'user-2',
        } as any)
        .mockResolvedValueOnce({
          id: 'owner-member',
          communityId: 'community-1',
          role: CommunityMemberRole.OWNER,
        } as any);
      communityRepo.findOne.mockResolvedValue({ id: 'community-1' } as any);
      memberRepo.remove.mockResolvedValue({} as any);

      await service.rejectMember('member-1', 'user-1');

      expect(memberRepo.remove).toHaveBeenCalled();
    });

    it('should throw if non-admin tries to reject', async () => {
      memberRepo.findOne
        .mockResolvedValueOnce({
          id: 'member-1',
          communityId: 'community-1',
        } as any)
        .mockResolvedValueOnce({
          id: 'member-2',
          communityId: 'community-1',
          role: CommunityMemberRole.MEMBER,
        } as any);
      communityRepo.findOne.mockResolvedValue({ id: 'community-1' } as any);

      await expect(service.rejectMember('member-1', 'user-2')).rejects.toThrow(
        'Only admins can reject members'
      );
    });
  });

  describe('removeMember', () => {
    it('should remove member from community', async () => {
      memberRepo.findOne
        .mockResolvedValueOnce({
          id: 'member-1',
          communityId: 'community-1',
          userId: 'user-2',
          profileId: 'profile-2',
          role: CommunityMemberRole.MEMBER,
        } as any)
        .mockResolvedValueOnce({
          id: 'admin-member',
          communityId: 'community-1',
          role: CommunityMemberRole.OWNER,
        } as any);
      communityRepo.findOne.mockResolvedValue({
        id: 'community-1',
        ownerId: 'user-1',
        chatRoomId: 'chat-room-123',
        memberCount: 2,
      } as any);
      memberRepo.remove.mockResolvedValue({} as any);
      communityRepo.save.mockImplementation((c) => Promise.resolve(c as any));

      await service.removeMember('member-1', 'user-1');

      expect(memberRepo.remove).toHaveBeenCalled();
    });

    it('should throw if trying to remove owner', async () => {
      memberRepo.findOne.mockResolvedValue({
        id: 'member-1',
        communityId: 'community-1',
        role: CommunityMemberRole.OWNER,
      } as any);
      communityRepo.findOne.mockResolvedValue({
        id: 'community-1',
        ownerId: 'user-1',
      } as any);

      await expect(service.removeMember('member-1', 'user-1')).rejects.toThrow(
        'Cannot remove the owner'
      );
    });

    it('should throw if member tries to remove another member', async () => {
      memberRepo.findOne
        .mockResolvedValueOnce({
          id: 'member-1',
          communityId: 'community-1',
          role: CommunityMemberRole.MEMBER,
        } as any)
        .mockResolvedValueOnce({
          id: 'member-2',
          communityId: 'community-1',
          role: CommunityMemberRole.MEMBER,
        } as any);
      communityRepo.findOne.mockResolvedValue({ id: 'community-1' } as any);

      await expect(service.removeMember('member-1', 'user-2')).rejects.toThrow(
        'Members cannot remove other members'
      );
    });
  });

  describe('updateMemberRole', () => {
    it('should update member role', async () => {
      memberRepo.findOne
        .mockResolvedValueOnce({
          id: 'member-1',
          communityId: 'community-1',
          role: CommunityMemberRole.MEMBER,
        } as any)
        .mockResolvedValueOnce({
          id: 'owner-member',
          communityId: 'community-1',
          role: CommunityMemberRole.OWNER,
        } as any);
      communityRepo.findOne.mockResolvedValue({
        id: 'community-1',
        ownerId: 'user-1',
      } as any);
      memberRepo.save.mockImplementation((m) =>
        Promise.resolve({ ...m, role: m.role } as any)
      );

      const result = await service.updateMemberRole(
        'member-1',
        CommunityMemberRole.ADMIN,
        'user-1'
      );

      expect(result.role).toBe(CommunityMemberRole.ADMIN);
    });

    it('should throw if trying to change owner role', async () => {
      memberRepo.findOne.mockResolvedValue({
        id: 'member-1',
        communityId: 'community-1',
        role: CommunityMemberRole.OWNER,
      } as any);

      await expect(
        service.updateMemberRole(
          'member-1',
          CommunityMemberRole.ADMIN,
          'user-1'
        )
      ).rejects.toThrow('Cannot change the owner role');
    });

    it('should throw if non-admin tries to change role', async () => {
      memberRepo.findOne
        .mockResolvedValueOnce({
          id: 'member-1',
          communityId: 'community-1',
          role: CommunityMemberRole.MEMBER,
        } as any)
        .mockResolvedValueOnce({
          id: 'member-2',
          communityId: 'community-1',
          role: CommunityMemberRole.MEMBER,
        } as any);
      communityRepo.findOne.mockResolvedValue({
        id: 'community-1',
        ownerId: 'user-3',
      } as any);

      await expect(
        service.updateMemberRole(
          'member-1',
          CommunityMemberRole.ADMIN,
          'user-2'
        )
      ).rejects.toThrow('Members cannot change member roles');
    });
  });

  describe('setCommunityChatRoom', () => {
    const community = { id: 'community-1', ownerId: 'owner-1' } as Community;

    it('lets the owner set the community chat room id', async () => {
      communityRepo.findOne.mockResolvedValue(community);
      communityRepo.update.mockResolvedValue({} as any);

      await service.setCommunityChatRoom(
        'community-1',
        'chat-room-123',
        'owner-1'
      );

      expect(communityRepo.update).toHaveBeenCalledWith('community-1', {
        chatRoomId: 'chat-room-123',
      });
    });

    it('refuses a non-member, a plain member and a missing requester', async () => {
      communityRepo.findOne.mockResolvedValue(community);
      memberRepo.findOne.mockResolvedValue(null);
      await expect(
        service.setCommunityChatRoom('community-1', 'room', 'platform-admin')
      ).rejects.toThrow('Only community admins can change');
      await expect(
        service.setCommunityChatRoom('community-1', 'room', undefined as never)
      ).rejects.toThrow('Only community admins can change');

      memberRepo.findOne.mockResolvedValue({
        role: CommunityMemberRole.MEMBER,
      } as CommunityMember);
      await expect(
        service.setCommunityChatRoom('community-1', 'room', 'member-1')
      ).rejects.toThrow('Only community admins can change');
      expect(communityRepo.update).not.toHaveBeenCalled();
    });
  });

  describe('getMember', () => {
    it('never looks a member up without a community and user id', async () => {
      await expect(
        service.getMember('community-1', undefined as never)
      ).resolves.toBeNull();
      await expect(
        service.getMember(undefined as never, 'u')
      ).resolves.toBeNull();
      expect(memberRepo.findOne).not.toHaveBeenCalled();
    });
  });

  describe('closeElection authority', () => {
    const election = {
      id: 'e1',
      communityId: 'community-1',
      status: 'open',
      candidates: [],
    } as unknown as CommunityElection;

    beforeEach(() => {
      electionRepo.findOne.mockResolvedValue({ ...election } as any);
      electionRepo.save.mockImplementation(async (v) => v as any);
      communityRepo.findOne.mockResolvedValue({
        id: 'community-1',
        ownerId: 'owner-1',
      } as Community);
    });

    it('refuses a requester who is not a member of that community', async () => {
      memberRepo.findOne.mockResolvedValue(null);
      await expect(
        service.closeElection('e1', 'platform-admin')
      ).rejects.toThrow('Only community admins can close an election');
      await expect(
        service.closeElection('e1', undefined as never)
      ).rejects.toThrow('Only community admins can close an election');
      expect(electionRepo.save).not.toHaveBeenCalled();
    });

    it('refuses a plain member', async () => {
      memberRepo.findOne.mockResolvedValue({
        role: CommunityMemberRole.MEMBER,
      } as CommunityMember);
      await expect(service.closeElection('e1', 'member-1')).rejects.toThrow(
        'Only community admins can close an election'
      );
    });

    it('refuses when the election belongs to another community than the route', async () => {
      await expect(
        service.closeElection('e1', 'owner-1', 'other-community')
      ).rejects.toThrow('Election not found');
    });

    it('lets the owner and a community moderator close it', async () => {
      await expect(
        service.closeElection('e1', 'owner-1', 'community-1')
      ).resolves.toMatchObject({ status: 'closed' });

      electionRepo.findOne.mockResolvedValue({ ...election } as any);
      memberRepo.findOne.mockResolvedValue({
        role: CommunityMemberRole.MODERATOR,
      } as CommunityMember);
      await expect(service.closeElection('e1', 'mod-1')).resolves.toMatchObject(
        { status: 'closed' }
      );
    });
  });

  describe('cancelInvite authority', () => {
    it('refuses a non-member and an invite whose community is gone', async () => {
      inviteRepo.findOne.mockResolvedValue({
        id: 'i1',
        communityId: 'community-1',
      } as CommunityInvite);
      communityRepo.findOne.mockResolvedValue({
        id: 'community-1',
        ownerId: 'owner-1',
      } as Community);
      memberRepo.findOne.mockResolvedValue(null);
      await expect(
        service.cancelInvite('i1', 'platform-admin')
      ).rejects.toThrow('Only admins can cancel invites');

      communityRepo.findOne.mockResolvedValue(null);
      await expect(
        service.cancelInvite('i1', 'platform-admin')
      ).rejects.toThrow('Community not found');
      expect(inviteRepo.remove).not.toHaveBeenCalled();
    });
  });

  describe('manager authority', () => {
    it('persists the appointed manager user and profile identifiers', async () => {
      const community = {
        id: 'community-1',
        ownerId: 'owner-1',
        managerId: null,
        managerProfileId: null,
      } as Community;
      communityRepo.findOne.mockResolvedValue(community);
      communityRepo.save.mockImplementation(async (value) => value as any);

      await expect(
        service.appointManager(
          'community-1',
          'manager-user-1',
          'manager-profile-1',
          'owner-1'
        )
      ).resolves.toMatchObject({
        managerId: 'manager-user-1',
        managerProfileId: 'manager-profile-1',
      });

      expect(communityRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          managerId: 'manager-user-1',
          managerProfileId: 'manager-profile-1',
        })
      );
    });

    it('refuses appoint and revoke from anyone but the community owner', async () => {
      communityRepo.findOne.mockResolvedValue({
        id: 'community-1',
        ownerId: 'owner-1',
        managerId: 'm',
        managerProfileId: 'mp',
      } as Community);

      await expect(
        service.appointManager('community-1', 'u', 'p', 'platform-admin')
      ).rejects.toThrow('Only the community owner can change its manager');
      await expect(
        service.revokeManager('community-1', 'platform-admin')
      ).rejects.toThrow('Only the community owner can change its manager');
      await expect(
        service.revokeManager('community-1', undefined as never)
      ).rejects.toThrow('Only the community owner can change its manager');
      expect(communityRepo.save).not.toHaveBeenCalled();
    });

    it('lets the owner revoke the manager', async () => {
      communityRepo.findOne.mockResolvedValue({
        id: 'community-1',
        ownerId: 'owner-1',
        managerId: 'm',
        managerProfileId: 'mp',
      } as Community);
      communityRepo.save.mockImplementation(async (v) => v as any);

      await expect(
        service.revokeManager('community-1', 'owner-1')
      ).resolves.toMatchObject({ managerId: null });
    });
  });

  describe('getCommunityChatRoom', () => {
    it('should return chat room id', async () => {
      communityRepo.findOne.mockResolvedValue({
        id: 'community-1',
        chatRoomId: 'chat-room-123',
      } as any);

      const result = await service.getCommunityChatRoom('community-1');

      expect(result).toEqual({ id: 'chat-room-123' });
    });

    it('should return null if no chat room', async () => {
      communityRepo.findOne.mockResolvedValue({
        id: 'community-1',
        chatRoomId: null,
      } as any);

      const result = await service.getCommunityChatRoom('community-1');

      expect(result).toBeNull();
    });
  });

  describe('inviteByEmail', () => {
    const adminMember = {
      communityId: 'community-1',
      userId: 'admin-1',
      role: CommunityMemberRole.ADMIN,
      status: CommunityMembershipStatus.APPROVED,
    } as any;

    beforeEach(() => {
      communityRepo.findOne.mockResolvedValue({
        id: 'community-1',
        name: 'Test Community',
      } as any);
      memberRepo.findOne.mockImplementation(async (where: any) =>
        where?.where?.userId === 'admin-1' ? adminMember : null
      );
      inviteRepo.findOne.mockResolvedValue(null);
      inviteRepo.create.mockImplementation((dto: any) => dto as any);
      inviteRepo.save.mockImplementation((invite: any) =>
        Promise.resolve({ id: 'invite-1', ...invite })
      );
    });

    it('creates a token invite with normalized email and expiry', async () => {
      const result = await service.inviteByEmail(
        { communityId: 'community-1', email: 'Guest@Example.com' },
        'admin-1'
      );

      expect(result.token).toEqual(expect.any(String));
      expect(result.inviteeEmail).toBe('guest@example.com');
      expect(result.inviteeId).toBeNull();
      expect(result.expiresAt).toBeInstanceOf(Date);
      expect(inviteRepo.save).toHaveBeenCalled();
    });

    it('attaches a known user id when provided', async () => {
      const result = await service.inviteByEmail(
        {
          communityId: 'community-1',
          email: 'member@example.com',
          inviteeUserId: 'user-2',
        },
        'admin-1'
      );

      expect(result.inviteeId).toBe('user-2');
      expect(result.inviteeEmail).toBe('member@example.com');
    });

    it('rejects invalid emails and non-admin inviters', async () => {
      await expect(
        service.inviteByEmail(
          { communityId: 'community-1', email: 'not-an-email' },
          'admin-1'
        )
      ).rejects.toThrow(RpcException);

      memberRepo.findOne.mockResolvedValue(null);
      await expect(
        service.inviteByEmail(
          { communityId: 'community-1', email: 'guest@example.com' },
          'random-1'
        )
      ).rejects.toThrow('Only admins can invite users');
    });

    it('rejects duplicate pending email invites', async () => {
      inviteRepo.findOne.mockImplementation(async (where: any) =>
        where?.where?.inviteeEmail ? ({ status: 'pending' } as any) : null
      );

      await expect(
        service.inviteByEmail(
          { communityId: 'community-1', email: 'guest@example.com' },
          'admin-1'
        )
      ).rejects.toThrow('Invite already pending');
    });
  });

  describe('acceptInviteByToken', () => {
    const pendingInvite = (overrides: object = {}) => ({
      id: 'invite-1',
      communityId: 'community-1',
      inviterId: 'admin-1',
      inviteeId: null,
      inviteeEmail: 'guest@example.com',
      token: 'token-123',
      status: CommunityMembershipStatus.PENDING,
      expiresAt: new Date(Date.now() + 60_000),
      ...overrides,
    });

    beforeEach(() => {
      communityRepo.findOne.mockResolvedValue({
        id: 'community-1',
        name: 'Test Community',
        memberCount: 1,
      } as any);
      communityRepo.save.mockImplementation((c) => Promise.resolve(c as any));
      memberRepo.create.mockImplementation((dto: any) => dto as any);
      memberRepo.save.mockImplementation((m) => Promise.resolve(m as any));
      inviteRepo.save.mockImplementation((invite: any) =>
        Promise.resolve({ ...invite })
      );
    });

    it('binds an anonymous invite to the claiming user and grants membership', async () => {
      inviteRepo.findOne.mockResolvedValue(pendingInvite() as any);
      memberRepo.findOne.mockResolvedValue(null);

      const { invite, community } = await service.acceptInviteByToken(
        'token-123',
        'user-9',
        'profile-9'
      );

      expect(invite.inviteeId).toBe('user-9');
      expect(invite.status).toBe(CommunityMembershipStatus.APPROVED);
      expect(invite).not.toHaveProperty('token');
      expect(memberRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          communityId: 'community-1',
          userId: 'user-9',
          status: CommunityMembershipStatus.APPROVED,
        })
      );
      expect(community.memberCount).toBe(2);
    });

    it('rejects used, expired, and misaddressed tokens', async () => {
      inviteRepo.findOne.mockResolvedValue(
        pendingInvite({ status: CommunityMembershipStatus.APPROVED }) as any
      );
      await expect(
        service.acceptInviteByToken('token-123', 'user-9', 'profile-9')
      ).rejects.toThrow('already used');

      inviteRepo.findOne.mockResolvedValue(
        pendingInvite({ expiresAt: new Date(Date.now() - 1000) }) as any
      );
      await expect(
        service.acceptInviteByToken('token-123', 'user-9', 'profile-9')
      ).rejects.toThrow('expired');

      inviteRepo.findOne.mockResolvedValue(
        pendingInvite({ inviteeId: 'user-1' }) as any
      );
      await expect(
        service.acceptInviteByToken('token-123', 'user-9', 'profile-9')
      ).rejects.toThrow('someone else');
    });
  });

  describe('discussion audience and invitation lifecycle', () => {
    it('protects private rosters while retaining approved member access', async () => {
      communityRepo.findOne.mockResolvedValue({
        id: 'community',
        isPrivate: true,
      } as any);
      memberRepo.find.mockResolvedValue([
        { profileId: 'member', communityId: 'community', status: 'approved' },
      ] as any);
      await expect(
        service.getVisibleMembers('community', 'outsider')
      ).rejects.toMatchObject({
        error: expect.objectContaining({ statusCode: 403 }),
      });
      await expect(
        service.getVisibleMembers('community', 'member')
      ).resolves.toHaveLength(1);
    });
    it('does not grant membership for cancelled or expired invitations', async () => {
      for (const state of [
        { status: 'rejected', expiresAt: new Date(Date.now() + 1000) },
        { status: 'pending', expiresAt: new Date(Date.now() - 1000) },
      ]) {
        inviteRepo.findOne.mockResolvedValue({
          id: 'invite',
          communityId: 'community',
          ...state,
        } as any);
        await expect(
          service.acceptInviteByToken('token', 'guest', 'profile')
        ).rejects.toMatchObject({
          error: expect.objectContaining({ statusCode: 404 }),
        });
        expect(memberRepo.save).not.toHaveBeenCalled();
        expect(inviteRepo.save).not.toHaveBeenCalled();
      }
    });
  });

  describe('findInvitePreview', () => {
    it('returns the public preview without the token', async () => {
      inviteRepo.findOne.mockResolvedValue({
        communityId: 'community-1',
        status: CommunityMembershipStatus.PENDING,
        expiresAt: new Date(Date.now() + 60_000),
      } as any);
      communityRepo.findOne.mockResolvedValue({
        id: 'community-1',
        name: 'Test Community',
        slug: 'test-community',
      } as any);

      const preview = await service.findInvitePreview('token-123');

      expect(preview).toEqual(
        expect.objectContaining({
          communityId: 'community-1',
          communityName: 'Test Community',
          communitySlug: 'test-community',
        })
      );
      expect(preview).not.toHaveProperty('token');
    });

    it('returns null for used or expired invitations', async () => {
      inviteRepo.findOne.mockResolvedValue({
        status: CommunityMembershipStatus.APPROVED,
      } as any);
      await expect(service.findInvitePreview('used')).resolves.toBeNull();

      inviteRepo.findOne.mockResolvedValue({
        communityId: 'community-1',
        status: CommunityMembershipStatus.PENDING,
        expiresAt: new Date(Date.now() - 1000),
      } as any);
      await expect(service.findInvitePreview('old')).resolves.toBeNull();
    });
  });
});
