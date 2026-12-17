import {
  BadRequestException,
  HttpException,
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  NotFoundException,
  Param,
  Post,
  Put,
  Query,
  Optional,
  Req,
  UseGuards,
  Logger,
  ForbiddenException,
} from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { firstValueFrom } from 'rxjs';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiBody,
  ApiQuery,
} from '@nestjs/swagger';
import {
  CommunityCommands,
  ServiceTokens,
  RoleCommands,
  ChatCommands,
  AppScopeCommands,
  WorkspaceCommands,
  AuthCommands,
  ProfileCommands,
} from '@optimistic-tanuki/constants';
import {
  CommunityDto,
  CreateCommunityDto,
  UpdateCommunityDto,
  SearchCommunityDto,
  CommunityMemberDto,
  JoinCommunityDto,
  InviteToCommunityDto,
  InviteCommunityByEmailDto,
  AcceptCommunityInviteByTokenDto,
  CommunityInvitePreviewDto,
  CommunityInviteDto,
  AssignRoleDto,
  CommunityMembershipStatus,
  workspaceScopeName,
} from '@optimistic-tanuki/models';
import { AuthGuard } from '../../../auth/auth.guard';
import { Public } from '../../../decorators/public.decorator';
import { User, UserDetails } from '../../../decorators/user.decorator';
import { AppScope } from '../../../decorators/appscope.decorator';
import { PermissionsGuard } from '../../../guards/permissions.guard';
import { RequirePermissions } from '../../../decorators/permissions.decorator';
import { WorkspaceContext } from '../../../decorators/workspace-context.decorator';
import { WorkspaceContextGuard } from '../../../guards/workspace-context.guard';
import { CommunityWorkspaceProvisioner } from '../../../app/community-provisioning/community-workspace-provisioner.service';
import { CommunityInviteMailer } from './community-invite.mailer';
import { ChatGateway } from '../../../app/chat-gateway/chat.gateway';
import { SocialGateway } from '../../../app/social-gateway/social.gateway';

@ApiBearerAuth()
@UseGuards(AuthGuard, PermissionsGuard)
@ApiTags('community')
@Controller('social/community')
export class CommunityController {
  private readonly logger = new Logger(CommunityController.name);
  private readonly localHubCommunityPosterRole = 'local_hub_community_poster';

  constructor(
    @Inject(ServiceTokens.SOCIAL_SERVICE)
    private readonly socialClient: ClientProxy,
    @Inject(ServiceTokens.PERMISSIONS_SERVICE)
    private readonly permissionsClient: ClientProxy,
    @Inject(ServiceTokens.CHAT_COLLECTOR_SERVICE)
    private readonly chatClient: ClientProxy,
    @Inject(ServiceTokens.WORKSPACE_SERVICE)
    private readonly workspaceClient: ClientProxy,
    @Inject(ServiceTokens.AUTHENTICATION_SERVICE)
    private readonly authClient: ClientProxy,
    @Inject(ServiceTokens.PROFILE_SERVICE)
    private readonly profileClient: ClientProxy,
    private readonly communityProvisioner: CommunityWorkspaceProvisioner,
    private readonly inviteMailer: CommunityInviteMailer,
    @Optional() private readonly socialGateway?: SocialGateway
  ) {}

  @Optional() @Inject(ChatGateway) private readonly chatGateway?: ChatGateway;

  private invalidateSocialContent(): void {
    void this.chatGateway?.invalidateConversations();
    void Promise.resolve(
      this.socialGateway?.broadcastSocialContentInvalidated()
    ).catch(() => this.logger.warn('Live social invalidation unavailable'));
  }

  @Post()
  @RequirePermissions('community.create')
  @ApiOperation({ summary: 'Create a new community' })
  @ApiResponse({
    status: 201,
    description: 'The community has been successfully created.',
    type: CommunityDto,
  })
  async createCommunity(
    @User() user: UserDetails,
    @Body() dto: CreateCommunityDto,
    @AppScope() appScope: string
  ): Promise<CommunityDto> {
    const community = await firstValueFrom(
      this.socialClient.send(
        { cmd: CommunityCommands.CREATE },
        {
          dto,
          userId: user.userId,
          profileId: user.profileId,
          appScope,
        }
      )
    );

    await this.provisionCommunityWorkspace(community, user, appScope);

    try {
      const communityManagerRole = await firstValueFrom(
        this.permissionsClient.send(
          { cmd: RoleCommands.GetByName },
          { name: 'community_manager', appScope }
        )
      );

      if (communityManagerRole) {
        await firstValueFrom(
          this.permissionsClient.send({ cmd: RoleCommands.Assign }, {
            roleId: communityManagerRole.id,
            profileId: user.profileId,
            appScopeId: communityManagerRole.appScope?.id || appScope,
            targetId: community.id,
          } as AssignRoleDto)
        );
        this.logger.log(
          `Assigned community_manager role to profile ${user.profileId} for community ${community.id}`
        );
      }
    } catch (err) {
      this.logger.error(
        `Failed to assign community_manager role: ${err?.message || err}`
      );
    }

    try {
      const chatRoom = await firstValueFrom(
        this.chatClient.send(
          { cmd: ChatCommands.CREATE_COMMUNITY_CHAT },
          {
            communityId: community.id,
            ownerId: user.profileId,
            name: community.name,
          }
        )
      );

      if (chatRoom && chatRoom.id) {
        await firstValueFrom(
          this.socialClient.send(
            { cmd: 'SET_COMMUNITY_CHAT_ROOM' },
            {
              communityId: community.id,
              chatRoomId: chatRoom.id,
              requesterId: user.userId,
            }
          )
        );
        community.chatRoomId = chatRoom.id;
        this.logger.log(`Created chat room for community ${community.id}`);
      }
    } catch (err) {
      this.logger.error(`Failed to create chat room: ${err?.message || err}`);
    }

    this.invalidateSocialContent();
    return community;
  }

  // Workspace provisioning lives in CommunityWorkspaceProvisioner (G2a shared
  // saga core) — this controller delegates to it, then applies its own
  // route-specific `community_manager` assignment at the call site.
  private provisionCommunityWorkspace(
    community: CommunityDto,
    user: UserDetails,
    appScope: string
  ): Promise<void> {
    return this.communityProvisioner.provision(community, user, appScope);
  }

  private discoveryScope(user?: UserDetails, requested?: string) {
    if (user?.appId === 'client-interface') return 'social';
    if (user?.appId === 'local-hub') return 'local-hub';
    return requested;
  }

  @Get('top-active')
  @ApiOperation({ summary: 'Get top active communities' })
  @ApiResponse({
    status: 200,
    description: 'The top active communities have been successfully retrieved.',
    type: [CommunityDto],
  })
  async getTopActiveCommunities(
    @Query('limit') limit?: number,
    @Query('appScope') appScope?: string,
    @User() user?: UserDetails
  ): Promise<CommunityDto[]> {
    return await firstValueFrom(
      this.socialClient.send(
        { cmd: CommunityCommands.GET_TOP_ACTIVE },
        {
          limit: limit || 10,
          appScope: this.discoveryScope(user, appScope) || 'social',
          ...(user?.profileId ? { requestingProfileId: user.profileId } : {}),
        }
      )
    );
  }

  @Public()
  @Get('slug/:slug')
  @ApiOperation({ summary: 'Get a community by slug' })
  @ApiResponse({
    status: 200,
    description: 'The community has been successfully retrieved.',
    type: CommunityDto,
  })
  async getCommunityBySlug(
    @Param('slug') slug: string,
    @User() user?: UserDetails
  ): Promise<CommunityDto | null> {
    return await firstValueFrom(
      this.socialClient.send(
        { cmd: CommunityCommands.FIND_BY_SLUG },
        {
          slug,
          ...(user?.profileId ? { requestingProfileId: user.profileId } : {}),
        }
      )
    );
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a community by ID' })
  @ApiResponse({
    status: 200,
    description: 'The community has been successfully retrieved.',
    type: CommunityDto,
  })
  async getCommunity(
    @Param('id') id: string,
    @User() user?: UserDetails
  ): Promise<CommunityDto> {
    return await firstValueFrom(
      this.socialClient.send(
        { cmd: CommunityCommands.FIND },
        {
          id,
          ...(user?.profileId ? { requestingProfileId: user.profileId } : {}),
        }
      )
    );
  }

  @Post('search')
  @ApiOperation({ summary: 'Search for communities' })
  @ApiResponse({
    status: 200,
    description: 'The communities have been successfully retrieved.',
    type: [CommunityDto],
  })
  async searchCommunities(
    @Body() criteria: SearchCommunityDto,
    @AppScope() appScope: string,
    @User() user?: UserDetails
  ): Promise<CommunityDto[]> {
    return await firstValueFrom(
      this.socialClient.send(
        { cmd: CommunityCommands.FIND_MANY },
        {
          criteria,
          appScope: this.discoveryScope(user, appScope),
          ...(user?.profileId ? { requestingProfileId: user.profileId } : {}),
        }
      )
    );
  }

  @Get()
  @ApiOperation({ summary: 'List all communities' })
  @ApiResponse({
    status: 200,
    description: 'The communities have been successfully retrieved.',
    type: [CommunityDto],
  })
  @ApiQuery({ name: 'name', required: false })
  async listCommunities(
    @Query('name') name?: string,
    @AppScope() appScope?: string,
    @User() user?: UserDetails
  ): Promise<CommunityDto[]> {
    return await firstValueFrom(
      this.socialClient.send(
        { cmd: CommunityCommands.FIND_MANY },
        {
          criteria: { name },
          appScope: this.discoveryScope(user, appScope),
          ...(user?.profileId ? { requestingProfileId: user.profileId } : {}),
        }
      )
    );
  }

  @Put(':id')
  @WorkspaceContext({
    kind: 'community',
    source: 'params',
    path: 'id',
    sourceService: 'social',
    strict: true,
  })
  @UseGuards(AuthGuard, WorkspaceContextGuard, PermissionsGuard)
  @RequirePermissions('community.update')
  @ApiOperation({ summary: 'Update a community' })
  @ApiResponse({
    status: 200,
    description: 'The community has been successfully updated.',
    type: CommunityDto,
  })
  async updateCommunity(
    @Param('id') id: string,
    @User() user: UserDetails,
    @Body() dto: UpdateCommunityDto
  ): Promise<CommunityDto> {
    const updated = await firstValueFrom(
      this.socialClient.send(
        { cmd: CommunityCommands.UPDATE },
        { id, dto, userId: user.userId }
      )
    );
    this.invalidateSocialContent();
    return updated;
  }

  @Delete(':id')
  @WorkspaceContext({
    kind: 'community',
    source: 'params',
    path: 'id',
    sourceService: 'social',
    strict: true,
  })
  @UseGuards(AuthGuard, WorkspaceContextGuard, PermissionsGuard)
  @RequirePermissions('community.delete')
  @ApiOperation({ summary: 'Delete a community' })
  @ApiResponse({
    status: 200,
    description: 'The community has been successfully deleted.',
  })
  async deleteCommunity(
    @Param('id') id: string,
    @User() user: UserDetails
  ): Promise<void> {
    await firstValueFrom(
      this.socialClient.send(
        { cmd: CommunityCommands.DELETE },
        { id, userId: user.userId }
      )
    );
    this.invalidateSocialContent();
  }

  @Post(':id/join')
  @ApiOperation({ summary: 'Join a community' })
  @ApiResponse({
    status: 201,
    description: 'Successfully joined the community.',
    type: CommunityMemberDto,
  })
  async joinCommunity(
    @Param('id') id: string,
    @User() user: UserDetails,
    @AppScope() appScope: string
  ): Promise<CommunityMemberDto> {
    const member = await firstValueFrom(
      this.socialClient.send(
        { cmd: CommunityCommands.JOIN },
        {
          dto: { communityId: id },
          userId: user.userId,
          profileId: user.profileId,
        }
      )
    );

    if (member?.status === CommunityMembershipStatus.APPROVED) {
      this.invalidateSocialContent();
      await this.assignCommunityPostingRole(user.profileId, id, appScope);
    }

    return member;
  }

  @Post(':id/leave')
  @ApiOperation({ summary: 'Leave a community' })
  @ApiResponse({
    status: 200,
    description: 'Successfully left the community.',
  })
  async leaveCommunity(
    @Param('id') id: string,
    @User() user: UserDetails,
    @AppScope() appScope: string
  ): Promise<void> {
    await firstValueFrom(
      this.socialClient.send(
        { cmd: CommunityCommands.LEAVE },
        { communityId: id, userId: user.userId }
      )
    );

    this.invalidateSocialContent();
    await this.unassignCommunityPostingRole(user.profileId, id, appScope);
  }

  @Get(':id/members')
  @ApiOperation({ summary: 'Get community members' })
  @ApiResponse({
    status: 200,
    description: 'The members have been successfully retrieved.',
    type: [CommunityMemberDto],
  })
  async getMembers(
    @Param('id') id: string,
    @User() user: UserDetails
  ): Promise<CommunityMemberDto[]> {
    return await firstValueFrom(
      this.socialClient.send(
        { cmd: CommunityCommands.GET_VISIBLE_MEMBERS },
        { communityId: id, requestingProfileId: user?.profileId }
      )
    ).catch((error) => {
      throw new HttpException(
        { message: error?.message },
        error?.statusCode ?? 503
      );
    });
  }

  @Get('user/communities')
  @ApiOperation({ summary: 'Get user communities' })
  @ApiResponse({
    status: 200,
    description: 'The user communities have been successfully retrieved.',
    type: [CommunityDto],
  })
  async getUserCommunities(
    @User() user: UserDetails,
    @AppScope() appScope: string
  ): Promise<CommunityDto[]> {
    return await firstValueFrom(
      this.socialClient.send(
        { cmd: CommunityCommands.GET_USER_COMMUNITIES },
        { userId: user.userId, appScope: this.discoveryScope(user, appScope) }
      )
    );
  }

  @Get('profile/:profileId/communities')
  @ApiOperation({ summary: 'Get communities for a profile' })
  @ApiResponse({
    status: 200,
    description:
      'The communities for the profile have been successfully retrieved.',
    type: [CommunityDto],
  })
  async getCommunitiesByProfileId(
    @Param('profileId') profileId: string,
    @AppScope() appScope: string,
    @User() user?: UserDetails
  ): Promise<CommunityDto[]> {
    return await firstValueFrom(
      this.socialClient.send(
        { cmd: 'getCommunitiesByProfileId' },
        { profileId, appScope: this.discoveryScope(user, appScope) }
      )
    );
  }

  @Post(':id/invite')
  @WorkspaceContext({
    kind: 'community',
    source: 'params',
    path: 'id',
    sourceService: 'social',
    strict: true,
  })
  @UseGuards(AuthGuard, WorkspaceContextGuard, PermissionsGuard)
  @RequirePermissions('community.invite')
  @ApiOperation({ summary: 'Invite a user to a community' })
  @ApiResponse({
    status: 201,
    description: 'Successfully sent invite.',
    type: CommunityInviteDto,
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: { inviteeUserId: { type: 'string' } },
      required: ['inviteeUserId'],
    },
  })
  async inviteUser(
    @Param('id') id: string,
    @User() user: UserDetails,
    @Body() dto: { inviteeUserId: string }
  ): Promise<CommunityInviteDto> {
    return await firstValueFrom(
      this.socialClient.send(
        { cmd: CommunityCommands.INVITE },
        {
          dto: { communityId: id, inviteeUserId: dto.inviteeUserId },
          inviterId: user.userId,
        }
      )
    );
  }

  @Post(':id/invites/email')
  @WorkspaceContext({
    kind: 'community',
    source: 'params',
    path: 'id',
    sourceService: 'social',
    strict: true,
  })
  @UseGuards(AuthGuard, WorkspaceContextGuard, PermissionsGuard)
  @RequirePermissions('community.invite')
  @ApiOperation({ summary: 'Invite someone to a community by email' })
  @ApiResponse({
    status: 201,
    description: 'Email invitation created and sent.',
    type: CommunityInviteDto,
  })
  async inviteByEmail(
    @Param('id') id: string,
    @User() user: UserDetails,
    @Body() dto: InviteCommunityByEmailDto,
    @AppScope() appScope: string
  ): Promise<CommunityInviteDto> {
    const email = dto.email.trim().toLowerCase();
    // Best effort: when the address belongs to an existing user, attach the
    // user id so the invitation is also visible in-app. Unknown addresses
    // stay pure token invites claimed via the emailed link.
    let inviteeUserId: string | undefined;
    try {
      const resolved = await firstValueFrom(
        this.authClient.send({ cmd: AuthCommands.UserIdFromEmail }, { email })
      );
      if (typeof resolved === 'string' && resolved) {
        inviteeUserId = resolved;
      }
    } catch {
      inviteeUserId = undefined;
    }

    const created = await firstValueFrom(
      this.socialClient.send(
        { cmd: CommunityCommands.INVITE_BY_EMAIL },
        {
          dto: { communityId: id, email, inviteeUserId },
          inviterId: user.userId,
        }
      )
    );

    const community = await firstValueFrom(
      this.socialClient.send({ cmd: CommunityCommands.FIND }, { id })
    ).catch(() => null);
    const inviterProfile = await firstValueFrom(
      this.profileClient.send(
        { cmd: ProfileCommands.Get },
        { id: user.profileId }
      )
    ).catch(() => null);

    // Courtesy only: the committed invitation works with or without the mail.
    await this.inviteMailer.send({
      actorAccountId: user.userId,
      recipientAccountId: inviteeUserId,
      email,
      token: created.token,
      communityName: community?.name,
      invitedByName: inviterProfile?.profileName,
      appScope: community?.appScope ?? appScope,
    });

    const { token: _token, ...sanitized } = created;
    return sanitized;
  }

  @Public()
  @Get('invites/by-token/:token')
  @ApiOperation({ summary: 'Preview a community email invitation' })
  @ApiResponse({
    status: 200,
    description: 'The invitation preview.',
    type: CommunityInvitePreviewDto,
  })
  async previewInviteByToken(
    @Param('token') token: string
  ): Promise<CommunityInvitePreviewDto> {
    const preview = await firstValueFrom(
      this.socialClient.send(
        { cmd: CommunityCommands.FIND_INVITE_BY_TOKEN },
        { token }
      )
    );
    if (!preview) {
      throw new NotFoundException('Invitation not found or expired');
    }
    return preview;
  }

  @Post('invites/claim')
  @ApiOperation({ summary: 'Claim a community email invitation' })
  @ApiResponse({
    status: 201,
    description: 'Invitation claimed; membership granted.',
  })
  async claimInviteByToken(
    @User() user: UserDetails,
    @Body() dto: AcceptCommunityInviteByTokenDto
  ): Promise<CommunityDto> {
    const { invite: _invite, community } = await firstValueFrom(
      this.socialClient.send(
        { cmd: CommunityCommands.ACCEPT_INVITE_BY_TOKEN },
        { token: dto.token, userId: user.userId, profileId: user.profileId }
      )
    ).catch((error) => {
      throw new HttpException(
        { message: error?.message ?? 'Invitation unavailable' },
        error?.statusCode ?? 503
      );
    });
    return community;
  }

  @Get(':id/invites')
  @RequirePermissions('community.manage')
  @ApiOperation({ summary: 'Get pending invites' })
  @ApiResponse({
    status: 200,
    description: 'The pending invites have been successfully retrieved.',
    type: [CommunityInviteDto],
  })
  async getPendingInvites(
    @Param('id') id: string,
    @User() user: UserDetails
  ): Promise<CommunityInviteDto[]> {
    return await firstValueFrom(
      this.socialClient.send(
        { cmd: CommunityCommands.GET_PENDING_INVITES },
        { communityId: id, userId: user.userId }
      )
    );
  }

  @Get(':id/join-requests')
  @RequirePermissions('community.manage')
  @ApiOperation({ summary: 'Get pending join requests' })
  @ApiResponse({
    status: 200,
    description: 'The pending join requests have been successfully retrieved.',
    type: [CommunityMemberDto],
  })
  async getPendingJoinRequests(
    @Param('id') id: string,
    @User() user: UserDetails
  ): Promise<CommunityMemberDto[]> {
    return await firstValueFrom(
      this.socialClient.send(
        { cmd: CommunityCommands.GET_PENDING_JOIN_REQUESTS },
        { communityId: id, userId: user.userId }
      )
    );
  }

  @Post('members/:memberId/approve')
  @WorkspaceContext({
    kind: 'community',
    source: 'params',
    path: 'memberId',
    sourceService: 'social',
    resource: 'member',
    strict: true,
  })
  @UseGuards(AuthGuard, WorkspaceContextGuard, PermissionsGuard)
  @RequirePermissions('community.manage')
  @ApiOperation({ summary: 'Approve a community member' })
  @ApiResponse({
    status: 200,
    description: 'Successfully approved the member.',
    type: CommunityMemberDto,
  })
  async approveMember(
    @Param('memberId') memberId: string,
    @User() user: UserDetails,
    @AppScope() appScope: string
  ): Promise<CommunityMemberDto> {
    const member = await firstValueFrom(
      this.socialClient.send(
        { cmd: CommunityCommands.APPROVE_MEMBER },
        { memberId, approverId: user.userId }
      )
    );

    if (member?.status === CommunityMembershipStatus.APPROVED) {
      this.invalidateSocialContent();
      await this.assignCommunityPostingRole(
        member.profileId,
        member.communityId,
        appScope
      );
    }

    return member;
  }

  @Post('members/:memberId/reject')
  @WorkspaceContext({
    kind: 'community',
    source: 'params',
    path: 'memberId',
    sourceService: 'social',
    resource: 'member',
    strict: true,
  })
  @UseGuards(AuthGuard, WorkspaceContextGuard, PermissionsGuard)
  @RequirePermissions('community.manage')
  @ApiOperation({ summary: 'Reject a community member' })
  @ApiResponse({
    status: 200,
    description: 'Successfully rejected the member.',
  })
  async rejectMember(
    @Param('memberId') memberId: string,
    @User() user: UserDetails
  ): Promise<void> {
    await firstValueFrom(
      this.socialClient.send(
        { cmd: CommunityCommands.REJECT_MEMBER },
        { memberId, rejecterId: user.userId }
      )
    );
    this.invalidateSocialContent();
  }

  @Delete('members/:memberId')
  @WorkspaceContext({
    kind: 'community',
    source: 'params',
    path: 'memberId',
    sourceService: 'social',
    resource: 'member',
    strict: true,
  })
  @UseGuards(AuthGuard, WorkspaceContextGuard, PermissionsGuard)
  @RequirePermissions('community.manage')
  @ApiOperation({ summary: 'Remove a community member' })
  @ApiResponse({
    status: 200,
    description: 'Successfully removed the member.',
  })
  async removeMember(
    @Param('memberId') memberId: string,
    @User() user: UserDetails,
    @AppScope() appScope: string
  ): Promise<void> {
    // Identify the member from social, never from the body: the posting role
    // is revoked for whoever and wherever this says, after social has
    // authorised the removal for that member's own community.
    const target = (await firstValueFrom(
      this.socialClient.send(
        { cmd: CommunityCommands.FIND_MEMBER },
        { id: memberId }
      )
    )) as { profileId?: string; communityId?: string } | null;
    await firstValueFrom(
      this.socialClient.send(
        { cmd: CommunityCommands.REMOVE_MEMBER },
        { memberId, removerId: user.userId }
      )
    );
    this.invalidateSocialContent();

    if (target?.profileId && target?.communityId) {
      await this.unassignCommunityPostingRole(
        target.profileId,
        target.communityId,
        appScope
      );
    }
  }

  @Get('members/:memberId/audit')
  @WorkspaceContext({
    kind: 'community',
    source: 'params',
    path: 'memberId',
    sourceService: 'social',
    resource: 'member',
    strict: true,
  })
  @UseGuards(AuthGuard, WorkspaceContextGuard, PermissionsGuard)
  @RequirePermissions('community.manage')
  async getMembershipAudit(
    @Param('memberId') memberId: string,
    @User() user: UserDetails,
    @Req() request: any
  ) {
    return firstValueFrom(
      this.socialClient.send(
        { cmd: 'GET_COMMUNITY_MEMBERSHIP_AUDIT' },
        {
          memberId,
          requesterId: user.userId,
          workspaceContext: request.workspaceContext,
        }
      )
    );
  }

  @Post('members/:memberId/suspend')
  @WorkspaceContext({
    kind: 'community',
    source: 'params',
    path: 'memberId',
    sourceService: 'social',
    resource: 'member',
    strict: true,
  })
  @UseGuards(AuthGuard, WorkspaceContextGuard, PermissionsGuard)
  @RequirePermissions('community.manage')
  async suspendMember(
    @Param('memberId') memberId: string,
    @User() user: UserDetails,
    @Req() request: any
  ) {
    const result = await firstValueFrom(
      this.socialClient.send(
        { cmd: 'SUSPEND_COMMUNITY_MEMBER' },
        {
          memberId,
          suspenderId: user.userId,
          workspaceContext: request.workspaceContext,
        }
      )
    );
    this.invalidateSocialContent();
    return result;
  }

  @Post('members/:memberId/reactivate')
  @WorkspaceContext({
    kind: 'community',
    source: 'params',
    path: 'memberId',
    sourceService: 'social',
    resource: 'member',
    strict: true,
  })
  @UseGuards(AuthGuard, WorkspaceContextGuard, PermissionsGuard)
  @RequirePermissions('community.manage')
  async reactivateMember(
    @Param('memberId') memberId: string,
    @User() user: UserDetails,
    @Req() request: any
  ) {
    const result = await firstValueFrom(
      this.socialClient.send(
        { cmd: 'REACTIVATE_COMMUNITY_MEMBER' },
        {
          memberId,
          reactivatorId: user.userId,
          workspaceContext: request.workspaceContext,
        }
      )
    );
    this.invalidateSocialContent();
    return result;
  }

  @Delete('invites/:inviteId')
  @WorkspaceContext({
    kind: 'community',
    source: 'params',
    path: 'inviteId',
    sourceService: 'social',
    resource: 'invite',
    strict: true,
  })
  @UseGuards(AuthGuard, WorkspaceContextGuard, PermissionsGuard)
  @RequirePermissions('community.manage')
  @ApiOperation({ summary: 'Cancel a community invite' })
  @ApiResponse({
    status: 200,
    description: 'Successfully cancelled the invite.',
  })
  async cancelInvite(
    @Param('inviteId') inviteId: string,
    @User() user: UserDetails
  ): Promise<void> {
    await firstValueFrom(
      this.socialClient.send(
        { cmd: CommunityCommands.CANCEL_INVITE },
        { inviteId, userId: user.userId }
      )
    );
  }

  @Post(':id/managers')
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
  @ApiResponse({
    status: 201,
    description: 'Successfully appointed the manager.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: { profileId: { type: 'string' } },
      required: ['profileId'],
    },
  })
  async appointManager(
    @Param('id') communityId: string,
    @Body() body: { profileId: string },
    @User() user: UserDetails,
    @AppScope() appScope: string
  ): Promise<void> {
    await this.assertCommunityOwner(communityId, user.userId);
    const members = (await firstValueFrom(
      this.socialClient.send(
        { cmd: CommunityCommands.GET_MEMBERS },
        { communityId }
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
        { name: 'community_manager', appScope }
      )
    );

    if (!communityManagerRole) {
      throw new Error('community_manager role not found');
    }
    const workspaceScopeId = await this.getCommunityWorkspaceScopeId(
      communityId,
      appScope
    );

    await firstValueFrom(
      this.permissionsClient.send({ cmd: RoleCommands.Assign }, {
        roleId: communityManagerRole.id,
        profileId: body.profileId,
        appScopeId: workspaceScopeId,
        targetId: communityId,
      } as AssignRoleDto)
    );

    try {
      await firstValueFrom(
        this.socialClient.send(
          { cmd: CommunityCommands.APPOINT_MANAGER },
          {
            communityId,
            userId: appointedMember.userId,
            profileId: appointedMember.profileId,
            requesterId: user.userId,
          }
        )
      );
    } catch (error) {
      try {
        await firstValueFrom(
          this.permissionsClient.send(
            { cmd: 'Unassign:Role:ByTarget' },
            {
              profileId: body.profileId,
              roleId: communityManagerRole.id,
              appScopeId: workspaceScopeId,
              targetId: communityId,
            }
          )
        );
      } catch (rollbackError) {
        this.logger.error(
          `Failed to roll back manager role after Social appointment failure: ${
            rollbackError?.message || rollbackError
          }`
        );
      }
      throw error;
    }

    this.logger.log(
      `Appointed profile ${body.profileId} as manager for community ${communityId}`
    );
  }

  @Delete(':id/managers/:profileId')
  @WorkspaceContext({
    kind: 'community',
    source: 'params',
    path: 'id',
    sourceService: 'social',
    strict: true,
  })
  @UseGuards(AuthGuard, WorkspaceContextGuard, PermissionsGuard)
  @RequirePermissions('community.manage')
  @ApiOperation({ summary: 'Revoke community manager role' })
  @ApiResponse({
    status: 200,
    description: 'Successfully revoked the manager role.',
  })
  async revokeManager(
    @Param('id') communityId: string,
    @Param('profileId') profileId: string,
    @User() user: UserDetails,
    @AppScope() appScope: string
  ): Promise<void> {
    await this.assertCommunityOwner(communityId, user.userId);
    const communityManagerRole = await firstValueFrom(
      this.permissionsClient.send(
        { cmd: RoleCommands.GetByName },
        { name: 'community_manager', appScope }
      )
    );

    if (!communityManagerRole) {
      throw new Error('community_manager role not found');
    }
    const workspaceScopeId = await this.getCommunityWorkspaceScopeId(
      communityId,
      appScope
    );

    await firstValueFrom(
      this.permissionsClient.send(
        { cmd: 'Unassign:Role:ByTarget' },
        {
          profileId,
          roleId: communityManagerRole.id,
          appScopeId: workspaceScopeId,
          targetId: communityId,
        }
      )
    );

    try {
      await firstValueFrom(
        this.socialClient.send(
          { cmd: CommunityCommands.REVOKE_MANAGER },
          { communityId, requesterId: user.userId }
        )
      );
    } catch (error) {
      try {
        await firstValueFrom(
          this.permissionsClient.send({ cmd: RoleCommands.Assign }, {
            roleId: communityManagerRole.id,
            profileId,
            appScopeId: workspaceScopeId,
            targetId: communityId,
          } as AssignRoleDto)
        );
      } catch (rollbackError) {
        this.logger.error(
          `Failed to restore manager role after Social revocation failure: ${
            rollbackError?.message || rollbackError
          }`
        );
      }
      throw error;
    }

    this.logger.log(
      `Revoked manager role for profile ${profileId} from community ${communityId}`
    );
  }

  @Get(':id/chat-room')
  @ApiOperation({ summary: 'Get community chat room' })
  @ApiResponse({
    status: 200,
    description: 'The community chat room',
  })
  async getChatRoom(
    @Param('id') communityId: string,
    @User() user: UserDetails
  ): Promise<{ id: string } | null> {
    try {
      const result = await firstValueFrom(
        this.socialClient.send(
          { cmd: 'GET_COMMUNITY_CHAT_ROOM' },
          { communityId, requestingProfileId: user.profileId }
        )
      );
      return result;
    } catch (err) {
      this.logger.error(`Failed to get chat room: ${err}`);
      throw new HttpException(
        { message: err?.message ?? 'Chat room unavailable' },
        err?.statusCode ?? 503
      );
    }
  }

  @Post(':id/chat-room')
  @WorkspaceContext({
    kind: 'community',
    source: 'params',
    path: 'id',
    sourceService: 'social',
    strict: true,
  })
  @UseGuards(AuthGuard, WorkspaceContextGuard, PermissionsGuard)
  @RequirePermissions('community.manage')
  @ApiOperation({ summary: 'Create or repair a community chat room' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        ownerId: { type: 'string' },
        name: { type: 'string' },
      },
      required: ['ownerId'],
    },
  })
  async ensureChatRoom(
    @Param('id') communityId: string,
    @Body() body: { ownerId: string; name?: string },
    @User() user: UserDetails
  ): Promise<{ id: string }> {
    // The chat room is created here before social is asked to store it, so
    // check first: a refusal must leave no chat room behind.
    await this.assertCommunityOwner(
      communityId,
      user.userId,
      'Only the community owner can manage its chat room'
    );
    const community = await firstValueFrom(
      this.socialClient.send(
        { cmd: CommunityCommands.FIND },
        { id: communityId }
      )
    );

    if (community?.chatRoomId) {
      try {
        await firstValueFrom(
          this.chatClient.send(
            { cmd: ChatCommands.GET_CONVERSATION },
            { conversationId: community.chatRoomId }
          )
        );
        return { id: community.chatRoomId };
      } catch {
        this.logger.warn(
          `Stored chat room ${community.chatRoomId} for community ${communityId} is stale; recreating`
        );
      }
    }

    const chatRoom = await firstValueFrom(
      this.chatClient.send(
        { cmd: ChatCommands.CREATE_COMMUNITY_CHAT },
        {
          communityId,
          ownerId: body.ownerId,
          name: body.name || community?.name || 'Community Chat',
        }
      )
    );

    await firstValueFrom(
      this.socialClient.send(
        { cmd: 'SET_COMMUNITY_CHAT_ROOM' },
        { communityId, chatRoomId: chatRoom.id, requesterId: user.userId }
      )
    );

    return { id: chatRoom.id };
  }

  /** Only the community's owner may change its manager, whatever global permissions the caller holds. */
  private async assertCommunityOwner(
    communityId: string,
    userId: string,
    message = 'Only the community owner can change its manager'
  ): Promise<void> {
    const community = (await firstValueFrom(
      this.socialClient.send(
        { cmd: CommunityCommands.FIND },
        { id: communityId }
      )
    )) as { ownerId?: string } | null;
    if (!community || !userId || community.ownerId !== userId) {
      throw new ForbiddenException(message);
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
  // O14 locality-compat reads (migrated from `/api/communities/*` so that
  // family can cut over): same commands, same guard posture
  // (@UseGuards(AuthGuard) overriding the stricter class default, @Public
  // where the source was public). Removed only when local-hub migrates —
  // see O14.
  @Public()
  @UseGuards(AuthGuard)
  @Get(':id/sub-communities')
  @ApiOperation({ summary: 'Get sub-communities of a locality community' })
  async getSubCommunities(@Param('id') id: string) {
    return await firstValueFrom(
      this.socialClient.send(
        { cmd: CommunityCommands.GET_SUB_COMMUNITIES },
        { parentId: id }
      )
    );
  }

  @UseGuards(AuthGuard)
  @Get(':id/membership')
  @ApiOperation({ summary: 'Check if authenticated user is a member' })
  async checkMembership(@Param('id') id: string, @User() user: UserDetails) {
    return await firstValueFrom(
      this.socialClient.send(
        { cmd: 'IS_COMMUNITY_MEMBER' },
        { communityId: id, userId: user.userId }
      )
    );
  }

  @Public()
  @UseGuards(AuthGuard)
  @Get(':id/manager')
  @ApiOperation({ summary: 'Get elected manager for a community' })
  async getCommunityManager(@Param('id') id: string) {
    return await firstValueFrom(
      this.socialClient.send(
        { cmd: CommunityCommands.GET_MANAGER },
        { communityId: id }
      )
    ).catch(() => null);
  }

  @Public()
  @UseGuards(AuthGuard)
  @Get(':id/election')
  @ApiOperation({ summary: 'Get active election for a community' })
  async getCommunityElection(@Param('id') id: string) {
    return await firstValueFrom(
      this.socialClient.send(
        { cmd: CommunityCommands.GET_ELECTION },
        { communityId: id }
      )
    ).catch(() => null);
  }

  @UseGuards(AuthGuard, WorkspaceContextGuard)
  @Post(':id/election/nominate')
  @ApiOperation({ summary: 'Nominate for community manager' })
  async nominateForElection(
    @Param('id') id: string,
    @User() user: UserDetails,
    @Body() body?: { nomineeId?: string; nomineeProfileId?: string }
  ) {
    return await firstValueFrom(
      this.socialClient.send(
        { cmd: CommunityCommands.NOMINATE },
        { communityId: id, userId: user.userId, profileId: user.profileId }
      )
    );
  }

  @UseGuards(AuthGuard, WorkspaceContextGuard)
  @Post(':id/election/vote')
  @ApiOperation({ summary: 'Vote for a candidate' })
  async voteInElection(
    @Param('id') id: string,
    // Accepts both spellings: local-hub sends `candidateUserId`, older
    // callers send `candidateId`. The service keys off the resolved value.
    @Body() body: { candidateId?: string; candidateUserId?: string },
    @User() user: UserDetails
  ) {
    const candidateId = body.candidateId ?? body.candidateUserId;
    return await firstValueFrom(
      this.socialClient.send(
        { cmd: CommunityCommands.VOTE },
        {
          communityId: id,
          voterId: user.userId,
          voterProfileId: user.profileId,
          candidateId,
        }
      )
    );
  }
}
