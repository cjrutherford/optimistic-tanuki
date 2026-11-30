import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Inject,
  Logger,
  Param,
  Post,
  Put,
  Query,
  Req,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { firstValueFrom, timeout } from 'rxjs';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import {
  CommunityCommands,
  RoleCommands,
  ServiceTokens,
  AppScopeCommands,
  WorkspaceCommands,
} from '@optimistic-tanuki/constants';
import { CommunityWorkspaceProvisioner } from '../../app/community-provisioning/community-workspace-provisioner.service';
import {
  AssignRoleDto,
  CommunityMembershipStatus,
  CommunityMemberRole,
  CreateCommunityDto,
  UpdateCommunityDto,
  CommunityMemberDto,
  InviteToCommunityDto,
  workspaceScopeName,
} from '@optimistic-tanuki/models';
import { AuthGuard } from '../../auth/auth.guard';
import { Public } from '../../decorators/public.decorator';
import { User, UserDetails } from '../../decorators/user.decorator';
import { AppScope } from '../../decorators/appscope.decorator';
import { RequirePermissions } from '../../decorators/permissions.decorator';
import { PermissionsGuard } from '../../guards/permissions.guard';
import { WorkspaceContextGuard } from '../../guards/workspace-context.guard';
import { WorkspaceContext } from '../../decorators/workspace-context.decorator';

@ApiTags('communities')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('communities')
export class CommunitiesController {
  private readonly logger = new Logger(CommunitiesController.name);
  private readonly localHubCommunityPosterRole = 'local_hub_community_poster';

  constructor(
    @Inject(ServiceTokens.SOCIAL_SERVICE)
    private readonly socialClient: ClientProxy,
    @Inject(ServiceTokens.PERMISSIONS_SERVICE)
    private readonly permissionsClient: ClientProxy,
    @Inject(ServiceTokens.WORKSPACE_SERVICE)
    private readonly workspaceClient: ClientProxy
  ) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'List all locality-based communities' })
  @ApiResponse({ status: 200, description: 'Array of locality communities.' })
  @ApiQuery({ name: 'localityType', required: false })
  async listCommunities(
    @AppScope() appScope: string,
    @Query('localityType') localityType?: string,
    @Req() request?: { user?: { profileId?: string } }
  ) {
    if (typeof appScope !== 'string' || !appScope.trim()) return [];
    const ownerConsole = appScope === 'owner-console';
    if (ownerConsole) await this.assertOwnerConsole(request);
    try {
      const scopeForQuery = ownerConsole ? undefined : appScope;
      const community = await firstValueFrom(
        this.socialClient.send(
          { cmd: CommunityCommands.LIST_LOCALITY },
          { appScope: scopeForQuery, localityType }
        )
      );
      if (!Array.isArray(community)) return [];
      return ownerConsole
        ? community
        : community.filter(
            (item: { isPrivate?: unknown; appScope?: unknown }) =>
              item?.isPrivate === false &&
              (!appScope || item.appScope === appScope)
          );
    } catch (error) {
      this.logger.error('Failed to list communities:', error);
      return [];
    }
  }

  @Public()
  @Get('my')
  @ApiOperation({ summary: 'Get communities for current user' })
  @ApiResponse({ status: 200, description: 'Array of user communities.' })
  async getMyCommunities(@Req() req: { user?: { userId?: string } }) {
    try {
      if (!req.user?.userId) {
        return [];
      }
      return await firstValueFrom(
        this.socialClient.send(
          { cmd: CommunityCommands.GET_USER_COMMUNITIES },
          { userId: req.user.userId }
        )
      );
    } catch (error) {
      this.logger.error('Failed to get user communities:', error);
      return [];
    }
  }

  @Put(':id/members/:memberId/role')
  @WorkspaceContext({
    kind: 'community',
    source: 'params',
    path: 'id',
    sourceService: 'social',
    strict: true,
  })
  @UseGuards(AuthGuard, WorkspaceContextGuard, PermissionsGuard)
  @RequirePermissions('community.manage')
  @ApiOperation({ summary: 'Update member role' })
  @ApiResponse({ status: 200, description: 'Member role updated.' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: { role: { type: 'string' } },
      required: ['role'],
    },
  })
  async updateMemberRole(
    @Param('id') id: string,
    @Param('memberId') memberId: string,
    @Body() body: { role: CommunityMemberRole },
    @User() user: UserDetails
  ) {
    try {
      return await firstValueFrom(
        this.socialClient.send(
          { cmd: 'UPDATE_COMMUNITY_MEMBER_ROLE' },
          {
            communityId: id,
            memberId,
            role: body.role,
            userId: user.userId,
          }
        )
      );
    } catch (error) {
      this.logger.error('Failed to update member role:', error);
      if (
        (error as { message?: string })?.message ===
        'Cannot change the owner role'
      ) {
        throw new ConflictException('Cannot change the owner role');
      }
      throw error;
    }
  }

  @Delete(':id/members/:memberId')
  @WorkspaceContext({
    kind: 'community',
    source: 'params',
    path: 'id',
    sourceService: 'social',
    strict: true,
  })
  @UseGuards(AuthGuard, WorkspaceContextGuard, PermissionsGuard)
  @RequirePermissions('community.member.remove')
  @ApiOperation({ summary: 'Remove member from community' })
  @ApiResponse({ status: 200, description: 'Member removed.' })
  async removeMember(
    @Param('id') id: string,
    @Param('memberId') memberId: string,
    @User() user: UserDetails
  ) {
    try {
      return await firstValueFrom(
        this.socialClient.send(
          { cmd: CommunityCommands.REMOVE_MEMBER },
          { communityId: id, memberId, removerId: user.userId }
        )
      );
    } catch (error) {
      this.logger.error('Failed to remove member:', error);
      throw error;
    }
  }

  @Post(':id/members/invite')
  @WorkspaceContext({
    kind: 'community',
    source: 'params',
    path: 'id',
    sourceService: 'social',
    strict: true,
  })
  @UseGuards(AuthGuard, WorkspaceContextGuard, PermissionsGuard)
  @RequirePermissions('community.invite')
  @ApiOperation({ summary: 'Invite user to community' })
  @ApiResponse({ status: 201, description: 'User invited.' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: { inviteeUserId: { type: 'string' } },
      required: ['inviteeUserId'],
    },
  })
  async inviteMember(
    @Param('id') id: string,
    @Body() body: { inviteeUserId: string },
    @User() user: UserDetails
  ) {
    try {
      const inviteDto: InviteToCommunityDto = {
        communityId: id,
        inviteeUserId: body.inviteeUserId,
      };
      // The handler reads `data.inviterId` — `inviteToCommunity(data.dto,
      // data.inviterId)` — so sending it as `userId` left the invite with no
      // inviter and the not-null constraint on community_invite.inviterId
      // rejected the insert.
      return await firstValueFrom(
        this.socialClient.send(
          { cmd: CommunityCommands.INVITE },
          { dto: inviteDto, inviterId: user.userId }
        )
      );
    } catch (error) {
      this.logger.error('Failed to invite member:', error);
      throw error;
    }
  }

  @Public()
  @Get(':id/sub-communities')
  @ApiOperation({ summary: 'Get sub-communities of a locality community' })
  @ApiResponse({ status: 200, description: 'Array of sub-communities.' })
  async getSubCommunities(
    @Param('id') id: string,
    @AppScope() appScope?: string
  ) {
    if (
      typeof appScope !== 'string' ||
      !appScope.trim() ||
      appScope === 'owner-console'
    )
      return [];
    try {
      const readParent = () =>
        firstValueFrom(
          this.socialClient
            .send({ cmd: CommunityCommands.FIND }, { id })
            .pipe(timeout(2500))
        );
      const eligible = (
        p: { id?: unknown; isPrivate?: unknown; appScope?: unknown } | null
      ) =>
        !!p && p.id === id && p.isPrivate === false && p.appScope === appScope;
      if (!eligible(await readParent())) return [];
      const children = await firstValueFrom(
        this.socialClient
          .send(
            { cmd: CommunityCommands.GET_SUB_COMMUNITIES },
            { parentId: id }
          )
          .pipe(timeout(2500))
      );
      if (!Array.isArray(children) || !eligible(await readParent())) return [];
      return children.filter(
        (child: { isPrivate?: unknown; appScope?: unknown }) =>
          child?.isPrivate === false && child.appScope === appScope
      );
    } catch (error) {
      this.logger.error('Failed to get sub-communities for %s:', id, error);
      return [];
    }
  }

  private async assertOwnerConsole(request?: {
    user?: { profileId?: string };
  }): Promise<void> {
    const profileId = request?.user?.profileId;
    if (!profileId)
      throw new ForbiddenException('Owner Console access required');
    let roles: unknown;
    try {
      roles = await firstValueFrom(
        this.permissionsClient
          .send(
            { cmd: RoleCommands.GetUserRoles },
            { profileId, appScope: 'owner-console' }
          )
          .pipe(timeout(2500))
      );
    } catch {
      throw new ServiceUnavailableException(
        'Owner Console authorization unavailable'
      );
    }
    const allowed = new Set([
      'owner_console_owner',
      'owner',
      'global_admin',
      'system_admin',
    ]);
    if (
      !Array.isArray(roles) ||
      !roles.some((item: { role?: { name?: string } }) =>
        allowed.has(item?.role?.name || '')
      )
    )
      throw new ForbiddenException('Owner Console access required');
  }

  private async readCommunityGovernance(
    id: string,
    appScope: string | undefined,
    request: { user?: { profileId?: string; userId?: string } } | undefined,
    cmd: string
  ) {
    if (typeof appScope !== 'string' || !appScope.trim()) return null;
    const owner = appScope === 'owner-console';
    if (owner) await this.assertOwnerConsole(request);
    try {
      const readParent = () =>
        firstValueFrom(
          this.socialClient
            .send({ cmd: CommunityCommands.FIND }, { id })
            .pipe(timeout(2500))
        );
      const eligible = async () => {
        const p = (await readParent()) as {
          id?: unknown;
          isPrivate?: unknown;
          appScope?: unknown;
        } | null;
        if (!p || p.id !== id || p.appScope !== appScope) return false;
        if (p.isPrivate === false) return true;
        if (p.isPrivate !== true || !request?.user?.userId) return false;
        return (
          (await firstValueFrom(
            this.socialClient
              .send(
                { cmd: 'IS_COMMUNITY_MEMBER' },
                { communityId: id, userId: request.user.userId }
              )
              .pipe(timeout(2500))
          )) === true
        );
      };
      if (!owner && !(await eligible())) return null;
      const result = await firstValueFrom(
        this.socialClient.send({ cmd }, { communityId: id }).pipe(timeout(2500))
      );
      if (!owner && !(await eligible())) return null;
      return result ?? null;
    } catch {
      return null;
    }
  }

  @Public()
  @Get(':id/manager')
  @ApiOperation({ summary: 'Get elected manager for a community' })
  @ApiResponse({ status: 200, description: 'Community manager or null.' })
  getCommunityManager(
    @Param('id') id: string,
    @AppScope() appScope?: string,
    @Req() request?: { user?: { profileId?: string; userId?: string } }
  ) {
    return this.readCommunityGovernance(
      id,
      appScope,
      request,
      CommunityCommands.GET_MANAGER
    );
  }

  @Public()
  @Get(':id/election')
  @ApiOperation({ summary: 'Get active election for a community' })
  @ApiResponse({ status: 200, description: 'Active election or null.' })
  getCommunityElection(
    @Param('id') id: string,
    @AppScope() appScope?: string,
    @Req() request?: { user?: { profileId?: string; userId?: string } }
  ) {
    return this.readCommunityGovernance(
      id,
      appScope,
      request,
      CommunityCommands.GET_ELECTION
    );
  }

  @Delete(':id/membership')
  @ApiOperation({ summary: 'Leave a community' })
  @ApiResponse({ status: 200, description: 'Successfully left.' })
  async leaveCommunity(
    @Param('id') id: string,
    @User() user: UserDetails,
    @AppScope() appScope: string
  ) {
    await firstValueFrom(
      this.socialClient.send(
        { cmd: CommunityCommands.LEAVE },
        { communityId: id, userId: user.userId }
      )
    );

    await this.unassignCommunityPostingRole(user.profileId, id, appScope);
  }

  @Get(':id/membership')
  @ApiOperation({ summary: 'Check if authenticated user is a member' })
  @ApiResponse({ status: 200, description: 'Boolean membership status.' })
  checkMembership(@Param('id') id: string, @User() user: UserDetails) {
    return firstValueFrom(
      this.socialClient.send(
        { cmd: 'IS_COMMUNITY_MEMBER' },
        { communityId: id, userId: user.userId }
      )
    );
  }

  @Post(':id/election')
  @WorkspaceContext({
    kind: 'community',
    source: 'params',
    path: 'id',
    sourceService: 'social',
    strict: true,
  })
  @UseGuards(AuthGuard, WorkspaceContextGuard, PermissionsGuard)
  @RequirePermissions('community.manage')
  @ApiOperation({ summary: 'Start an election for community manager' })
  @ApiResponse({ status: 201, description: 'Election started.' })
  startElection(
    @Param('id') id: string,
    @Body() body: { endsAt?: Date },
    @User() user: UserDetails
  ) {
    return firstValueFrom(
      this.socialClient.send(
        { cmd: CommunityCommands.START_ELECTION },
        { communityId: id, initiatedBy: user.userId, endsAt: body.endsAt }
      )
    );
  }

  @Post(':id/election/nominate')
  @WorkspaceContext({
    kind: 'community',
    source: 'params',
    path: 'id',
    sourceService: 'social',
    strict: true,
  })
  @UseGuards(AuthGuard, WorkspaceContextGuard)
  @ApiOperation({ summary: 'Nominate self for community manager' })
  @ApiResponse({ status: 201, description: 'Nominated as candidate.' })
  nominateForElection(@Param('id') id: string, @User() user: UserDetails) {
    return firstValueFrom(
      this.socialClient.send(
        { cmd: CommunityCommands.NOMINATE },
        { communityId: id, userId: user.userId, profileId: user.profileId }
      )
    );
  }

  @Post(':id/election/vote')
  @WorkspaceContext({
    kind: 'community',
    source: 'params',
    path: 'id',
    sourceService: 'social',
    strict: true,
  })
  @UseGuards(AuthGuard, WorkspaceContextGuard)
  @ApiOperation({ summary: 'Vote for a candidate' })
  @ApiResponse({ status: 201, description: 'Vote recorded.' })
  voteInElection(
    @Param('id') id: string,
    @Body() body: { candidateId: string },
    @User() user: UserDetails
  ) {
    return firstValueFrom(
      this.socialClient.send(
        { cmd: CommunityCommands.VOTE },
        {
          communityId: id,
          voterId: user.userId,
          voterProfileId: user.profileId,
          candidateId: body.candidateId,
        }
      )
    );
  }

  @Post(':id/election/close')
  @WorkspaceContext({
    kind: 'community',
    source: 'params',
    path: 'id',
    sourceService: 'social',
    strict: true,
  })
  @UseGuards(AuthGuard, WorkspaceContextGuard, PermissionsGuard)
  @RequirePermissions('community.manage')
  @ApiOperation({ summary: 'Close the election and declare winner' })
  @ApiResponse({ status: 200, description: 'Election closed.' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: { electionId: { type: 'string' } },
      required: ['electionId'],
    },
  })
  closeElection(
    @Param('id') id: string,
    @Body() body: { electionId: string },
    @User() user: UserDetails
  ) {
    return firstValueFrom(
      this.socialClient.send(
        { cmd: CommunityCommands.CLOSE_ELECTION },
        {
          electionId: body.electionId,
          communityId: id,
          requesterId: user.userId,
        }
      )
    );
  }

  @Post(':id/manager')
  @WorkspaceContext({
    kind: 'community',
    source: 'params',
    path: 'id',
    sourceService: 'social',
    strict: true,
  })
  @UseGuards(AuthGuard, WorkspaceContextGuard, PermissionsGuard)
  @RequirePermissions('community.manage')
  @ApiOperation({ summary: 'Appoint a community manager' })
  @ApiResponse({ status: 201, description: 'Manager appointed.' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        userId: { type: 'string' },
        profileId: { type: 'string' },
      },
      required: ['userId', 'profileId'],
    },
  })
  async appointManager(
    @Param('id') id: string,
    @Body() body: { userId: string; profileId: string },
    @User() user: UserDetails,
    @AppScope() appScope: string
  ): Promise<void> {
    await this.assertCommunityOwner(id, user.userId);
    const members = (await firstValueFrom(
      this.socialClient.send(
        { cmd: CommunityCommands.GET_MEMBERS },
        { communityId: id }
      )
    )) as Array<{ userId: string; profileId: string }>;
    const appointedMember = members.find(
      (member) => member.profileId === body.profileId
    );

    if (!appointedMember) {
      throw new BadRequestException(
        'The appointed manager must be an approved community member.'
      );
    }

    const communityManagerRole = await firstValueFrom(
      this.permissionsClient.send(
        { cmd: RoleCommands.GetByName },
        { name: 'community_manager', appScope: 'community' }
      )
    );
    if (!communityManagerRole) {
      throw new Error('community_manager role not found');
    }
    const workspaceScopeId = await this.getCommunityWorkspaceScopeId(
      id,
      appScope
    );

    await firstValueFrom(
      this.permissionsClient.send({ cmd: RoleCommands.Assign }, {
        roleId: communityManagerRole.id,
        profileId: appointedMember.profileId,
        appScopeId: workspaceScopeId,
        targetId: id,
      } as AssignRoleDto)
    );

    try {
      await firstValueFrom(
        this.socialClient.send(
          { cmd: CommunityCommands.APPOINT_MANAGER },
          {
            communityId: id,
            userId: appointedMember.userId,
            profileId: appointedMember.profileId,
            requesterId: user.userId,
          }
        )
      );
    } catch (error) {
      await firstValueFrom(
        this.permissionsClient.send(
          { cmd: 'Unassign:Role:ByTarget' },
          {
            profileId: appointedMember.profileId,
            roleId: communityManagerRole.id,
            appScopeId: workspaceScopeId,
            targetId: id,
          }
        )
      );
      throw error;
    }
  }

  @Delete(':id/manager')
  @WorkspaceContext({
    kind: 'community',
    source: 'params',
    path: 'id',
    sourceService: 'social',
    strict: true,
  })
  @UseGuards(AuthGuard, WorkspaceContextGuard, PermissionsGuard)
  @RequirePermissions('community.manage')
  @ApiOperation({ summary: 'Revoke community manager' })
  @ApiResponse({ status: 200, description: 'Manager revoked.' })
  async revokeManager(
    @Param('id') id: string,
    @User() user: UserDetails,
    @AppScope() appScope: string
  ): Promise<void> {
    await this.assertCommunityOwner(id, user.userId);
    const currentManager = (await firstValueFrom(
      this.socialClient.send(
        { cmd: CommunityCommands.GET_MANAGER },
        { communityId: id }
      )
    )) as { userId: string; profileId: string } | null;
    const communityManagerRole = currentManager
      ? await firstValueFrom(
          this.permissionsClient.send(
            { cmd: RoleCommands.GetByName },
            { name: 'community_manager', appScope: 'community' }
          )
        )
      : null;
    const workspaceScopeId =
      currentManager && communityManagerRole
        ? await this.getCommunityWorkspaceScopeId(id, appScope)
        : null;

    if (currentManager && communityManagerRole && workspaceScopeId) {
      await firstValueFrom(
        this.permissionsClient.send(
          { cmd: 'Unassign:Role:ByTarget' },
          {
            profileId: currentManager.profileId,
            roleId: communityManagerRole.id,
            appScopeId: workspaceScopeId,
            targetId: id,
          }
        )
      );
    }

    try {
      await firstValueFrom(
        this.socialClient.send(
          { cmd: CommunityCommands.REVOKE_MANAGER },
          { communityId: id, requesterId: user.userId }
        )
      );
    } catch (error) {
      if (currentManager && communityManagerRole && workspaceScopeId) {
        await firstValueFrom(
          this.permissionsClient.send({ cmd: RoleCommands.Assign }, {
            roleId: communityManagerRole.id,
            profileId: currentManager.profileId,
            appScopeId: workspaceScopeId,
            targetId: id,
          } as AssignRoleDto)
        );
      }
      throw error;
    }
  }

  /** Only the community's owner may change its manager, whatever global permissions the caller holds. */
  private async assertCommunityOwner(
    communityId: string,
    userId: string
  ): Promise<void> {
    const community = (await firstValueFrom(
      this.socialClient.send(
        { cmd: CommunityCommands.FIND },
        { id: communityId }
      )
    )) as { ownerId?: string } | null;
    if (!community || !userId || community.ownerId !== userId) {
      throw new ForbiddenException(
        'Only the community owner can change its manager'
      );
    }
  }

  private async getCommunityWorkspaceScopeId(
    communityId: string,
    appScope: string
  ): Promise<string> {
    const workspace = await firstValueFrom(
      this.workspaceClient.send(WorkspaceCommands.RESOLVE_BY_SOURCE, {
        appScope,
        source: { service: 'social', sourceId: communityId },
        requireActive: true,
      })
    );
    const scope = await firstValueFrom(
      this.permissionsClient.send(
        { cmd: AppScopeCommands.GetByName },
        { name: workspaceScopeName(workspace.workspaceId) }
      )
    );
    if (!scope?.id) {
      throw new Error('Community workspace permission scope was not found');
    }
    return scope.id;
  }

  private async assignCommunityPostingRole(
    profileId: string,
    communityId: string,
    appScope: string
  ): Promise<void> {
    if (appScope !== 'local-hub') {
      return;
    }

    try {
      const role = await firstValueFrom(
        this.permissionsClient.send(
          { cmd: RoleCommands.GetByName },
          { name: this.localHubCommunityPosterRole, appScope }
        )
      );

      if (!role) {
        this.logger.warn(
          `Role ${this.localHubCommunityPosterRole} was not found for scope ${appScope}`
        );
        return;
      }

      const existingAssignments = await firstValueFrom(
        this.permissionsClient.send(
          { cmd: RoleCommands.GetUserRoles },
          { profileId, appScope }
        )
      );

      const alreadyAssigned = Array.isArray(existingAssignments)
        ? existingAssignments.some(
            (assignment: any) =>
              assignment.role?.id === role.id &&
              assignment.targetId === communityId
          )
        : false;

      if (alreadyAssigned) {
        return;
      }

      await firstValueFrom(
        this.permissionsClient.send({ cmd: RoleCommands.Assign }, {
          roleId: role.id,
          profileId,
          appScopeId: role.appScope?.id || appScope,
          targetId: communityId,
        } as AssignRoleDto)
      );
    } catch (error) {
      this.logger.error(
        `Failed to assign ${this.localHubCommunityPosterRole} for community ${communityId}: ${error}`
      );
    }
  }

  private async unassignCommunityPostingRole(
    profileId: string,
    communityId: string,
    appScope: string
  ): Promise<void> {
    if (appScope !== 'local-hub') {
      return;
    }

    try {
      const role = await firstValueFrom(
        this.permissionsClient.send(
          { cmd: RoleCommands.GetByName },
          { name: this.localHubCommunityPosterRole, appScope }
        )
      );

      if (!role) {
        return;
      }

      await firstValueFrom(
        this.permissionsClient.send(
          { cmd: 'Unassign:Role:ByTarget' },
          {
            profileId,
            roleId: role.id,
            appScopeId: role.appScope?.id || appScope,
            targetId: communityId,
          }
        )
      );
    } catch (error) {
      this.logger.error(
        `Failed to unassign ${this.localHubCommunityPosterRole} for community ${communityId}: ${error}`
      );
    }
  }
}
