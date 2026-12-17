import {
  BadGatewayException,
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Inject,
  Logger,
  NotFoundException,
  NotImplementedException,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ClientProxy, RpcException } from '@nestjs/microservices';
import {
  ApiBody,
  ApiExtraModels,
  ApiOperation,
  ApiResponse,
  ApiTags,
  getSchemaPath,
} from '@nestjs/swagger';
import {
  AIOrchestrationCommands,
  PersonaTelosCommands,
  ProfileCommands,
  AuthCommands,
  ServiceTokens,
  TimelineCommands,
  RoleCommands,
  AppScopeCommands,
  PrivacyCommands,
} from '@optimistic-tanuki/constants';
import {
  CreateProfileDto,
  CreateTimelineDto,
  UpdateProfileDto,
  UpdateTimelineDto,
  ProfileDto,
} from '@optimistic-tanuki/profile-contracts';
import { PersonaTelosDto } from '@optimistic-tanuki/telos-contracts';
import { AuthGuard } from '../../auth/auth.guard';
import { User, UserDetails } from '../../decorators/user.decorator';
import {
  GuardianProfileFields,
  GuardianProfileRequestDto,
} from '@optimistic-tanuki/profile-contracts';
import { firstValueFrom, map } from 'rxjs';
import { PermissionsGuard } from '../../guards/permissions.guard';
import { RequirePermissions } from '../../decorators/permissions.decorator';
import { AppScope } from '../../decorators/appscope.decorator';
import {
  RoleInitService,
  RoleInitBuilder,
} from '@optimistic-tanuki/permission-lib';

@ApiTags('profile')
@Controller('profile')
@UseGuards(AuthGuard, PermissionsGuard)
export class ProfileController {
  private readonly OWNER_ROLE_NAMES = [
    'owner_console_owner',
    'global_admin',
    'system_admin',
  ];

  constructor(
    private readonly l: Logger,
    @Inject(ServiceTokens.PROFILE_SERVICE) private readonly client: ClientProxy,
    @Inject(ServiceTokens.AI_ORCHESTRATION_SERVICE)
    private readonly aiClient: ClientProxy,
    @Inject(ServiceTokens.AUTHENTICATION_SERVICE)
    private readonly authClient: ClientProxy,
    @Inject(ServiceTokens.TELOS_DOCS_SERVICE)
    private readonly telosDocsClient: ClientProxy,
    @Inject(ServiceTokens.PERMISSIONS_SERVICE)
    private readonly permissionsClient: ClientProxy,
    @Inject(ServiceTokens.SOCIAL_SERVICE)
    private readonly socialClient: ClientProxy,
    private readonly roleInit: RoleInitService
  ) {}

  private getAuthenticatedProfileId(user: UserDetails): string {
    if (!user?.profileId) {
      throw new ForbiddenException('Authenticated profile is required');
    }
    return user.profileId;
  }

  private assertOwnProfileRoute(profileId: string, user: UserDetails): string {
    const authenticatedProfileId = this.getAuthenticatedProfileId(user);
    if (profileId !== authenticatedProfileId) {
      throw new ForbiddenException(
        'Cannot modify another profile privacy state'
      );
    }
    return authenticatedProfileId;
  }

  private verifiedGuardianApp(
    user: UserDetails
  ): 'client-interface' | 'local-hub' {
    if (
      !user?.userId ||
      !user.appId ||
      !['client-interface', 'local-hub'].includes(user.appId)
    ) {
      throw new ForbiddenException('Guardian profile access is unavailable');
    }
    return user.appId as 'client-interface' | 'local-hub';
  }

  private async sendGuardianProfileRequest(
    command: string,
    request: GuardianProfileRequestDto
  ) {
    try {
      return await firstValueFrom(this.client.send({ cmd: command }, request));
    } catch (error) {
      const details =
        typeof (error as any)?.getError === 'function'
          ? (error as any).getError()
          : error;
      if (
        details?.statusCode === 403 ||
        details?.code === 'GUARDIAN_PROFILE_ACCESS_DENIED'
      ) {
        throw new ForbiddenException('Guardian profile access is unavailable');
      }
      if (
        details?.statusCode === 400 ||
        details?.code === 'INVALID_GUARDIAN_PROFILE_UPDATE'
      ) {
        throw new BadRequestException(
          'The profile update contains unsupported fields'
        );
      }
      throw error;
    }
  }

  @Get('dependents')
  async listGuardianDependents(@User() user: UserDetails) {
    const appId = this.verifiedGuardianApp(user);
    const dependents = await firstValueFrom(
      this.authClient.send(
        { cmd: AuthCommands.ListGuardianDependents },
        { guardianUserId: user.userId }
      )
    );
    const listed = await Promise.all(
      (Array.isArray(dependents) ? dependents : []).map(
        async (dependent: { dependentUserId: string; status: string }) => {
          const profile = await firstValueFrom(
            this.client.send(
              { cmd: ProfileCommands.GetGuardianConsoleProfile },
              { userId: dependent.dependentUserId, appScope: appId }
            )
          );
          if (
            !profile?.id ||
            profile.userId !== dependent.dependentUserId ||
            profile.appScope !== appId
          )
            return null;
          return {
            dependentUserId: dependent.dependentUserId,
            profileId: profile.id,
            profileName: profile.profileName || 'Dependent account',
            profilePic: profile.profilePic || '',
            coverPic: profile.coverPic || '',
            status: 'approved' as const,
          };
        }
      )
    );
    return listed.filter(
      (dependent): dependent is NonNullable<typeof dependent> =>
        dependent !== null
    );
  }

  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Create a new profile' })
  @ApiResponse({
    status: 201,
    description: 'The profile has been successfully created.',
  })
  @ApiResponse({ status: 400, description: 'Bad Request.' })
  @Post()
  @ApiExtraModels(CreateProfileDto)
  @ApiBody({
    schema: {
      allOf: [
        { $ref: getSchemaPath(CreateProfileDto) },
        {
          type: 'object',
          properties: { appId: { type: 'string' } },
        },
      ],
    },
  })
  async createProfile(
    @Body() createProfileDto: CreateProfileDto & { appId?: string },
    @AppScope() appScope: string,
    @User() user: UserDetails
  ) {
    if (!createProfileDto.userId || createProfileDto.userId !== user?.userId) {
      throw new ForbiddenException(
        'A profile can only be created for the authenticated user'
      );
    }
    const authenticatedProfileDto = {
      ...createProfileDto,
      userId: user.userId,
    };
    const createdProfile: ProfileDto = await firstValueFrom(
      this.client.send({ cmd: ProfileCommands.Create }, authenticatedProfileDto)
    );
    this.l.log(`Profile created with ID: ${createdProfile.id}`);
    if (['forgeofwill'].includes(createProfileDto.appId))
      firstValueFrom(
        this.aiClient.send(
          { cmd: AIOrchestrationCommands.PROFILE_INITIALIZE },
          { profileId: createdProfile.id, appId: createProfileDto.appId }
        )
      )
        .then(() => {
          this.l.log(
            `AI orchestration initialized for profile ID: ${createdProfile.id}`
          );
        })
        .catch((e) => this.l.error('Error initializing AI orchestration:', e));

    // Initialize permissions for the profile
    await this.initializeProfilePermissions(
      createdProfile,
      user.userId,
      appScope
    );

    // Attempt to request a refreshed token that includes the profileId so callers can switch tokens
    try {
      const issueResp: any = await firstValueFrom(
        this.authClient.send(
          { cmd: AuthCommands.Issue },
          { userId: user.userId, profileId: createdProfile.id }
        )
      );
      const newToken = issueResp?.data?.newToken || issueResp?.newToken || null;
      if (newToken) {
        return { profile: createdProfile, newToken };
      }
    } catch (e) {
      this.l.warn(
        'Could not issue refreshed token for profile creation:',
        e?.message || e
      );
    }

    return createdProfile;
  }

  /**
   * Initialize permissions for a newly created profile.
   * Checks for existing global roles to determine if user should get owner or standard roles.
   * Always includes asset permissions for profile picture/cover uploads.
   */
  private async initializeProfilePermissions(
    profile: ProfileDto,
    userId: string,
    appScope: string
  ): Promise<void> {
    try {
      const effectiveAppScope =
        appScope === 'owner-console' ? 'global' : appScope;

      // Check if user has existing global owner roles
      const hasGlobalOwnerRoles = await this.checkUserHasGlobalOwnerRoles(
        profile.id
      );

      const builder = new RoleInitBuilder()
        .setScopeName(effectiveAppScope)
        .setProfile(profile.id)
        .addDefaultProfileOwner(profile.id, effectiveAppScope)
        .addAssetOwnerPermissions(); // Always allow asset operations for profile updates

      if (hasGlobalOwnerRoles) {
        // User has global owner roles, assign owner roles for this app scope
        this.l.log(
          `User has global owner roles, assigning owner roles for ${effectiveAppScope}`
        );
        builder.addOwnerScopeDefaults();
      } else {
        // Assign standard user roles for the app scope
        this.l.log(`Assigning standard user roles for ${effectiveAppScope}`);
        builder.addAppScopeDefaults();
      }

      const roleInitOptions = builder.build();
      this.l.debug(
        `initializeProfilePermissions built role init options for profile=${profile.id} scope=${effectiveAppScope}`
      );
      // Use processNow to wait for permissions to be set up before returning
      await this.roleInit.processNow(roleInitOptions);
    } catch (e) {
      this.l.error('Error initializing profile permissions:', e?.message || e);
    }
  }

  /**
   * Check if user has global owner-level roles.
   */
  private async checkUserHasGlobalOwnerRoles(
    profileId: string
  ): Promise<boolean> {
    try {
      const globalScope = await firstValueFrom(
        this.permissionsClient.send(
          { cmd: AppScopeCommands.GetByName },
          { name: 'global' }
        )
      );

      if (!globalScope) return false;

      const userRoles = await firstValueFrom(
        this.permissionsClient.send(
          { cmd: RoleCommands.GetUserRoles },
          { profileId, appScopeId: globalScope.id }
        )
      );

      // Check if any role is an owner-level role
      return (
        userRoles?.some((assignment: any) =>
          this.OWNER_ROLE_NAMES.includes(assignment.role?.name)
        ) ?? false
      );
    } catch (e) {
      this.l.warn('Could not check global owner roles:', e?.message || e);
      return false;
    }
  }

  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Get all profiles' })
  @ApiResponse({
    status: 200,
    description: 'The profiles have been successfully retrieved.',
  })
  @ApiResponse({ status: 404, description: 'Profiles not found.' })
  @Get()
  getAllProfiles(
    @User() user: UserDetails,
    @Param('query') query: Partial<ProfileDto>,
    @AppScope() appScope: string
  ) {
    this.l.debug(`User payload: ${JSON.stringify(user)}`);
    const isOwnerConsole = appScope === 'owner-console';
    this.l.log(
      `Fetching ${isOwnerConsole ? 'all' : ''} profiles for user: ${
        user.userId
      } (appScope: ${appScope})`
    );
    const where = isOwnerConsole
      ? { ...query }
      : { userId: user.userId, ...query };
    return this.client.send({ cmd: ProfileCommands.GetAll }, { where });
  }

  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Discover profiles available for direct messages' })
  @ApiResponse({
    status: 200,
    description: 'Profiles in the current app scope or global scope.',
  })
  @Get('discover')
  getDiscoverableProfiles(
    @User() user: UserDetails,
    @AppScope() appScope: string
  ) {
    const signedScope =
      user.appId === 'local-hub' || user.appId === 'client-interface'
        ? user.appId
        : appScope;
    const effectiveScope =
      signedScope === 'owner-console' ? 'global' : signedScope;
    return this.client
      .send<ProfileDto[]>(
        { cmd: ProfileCommands.GetAll },
        {
          where: [
            { appScope: effectiveScope },
            { appScope: 'global' },
            { appScope: null },
          ],
        }
      )
      .pipe(
        map((profiles) =>
          profiles.filter(
            (profile) =>
              profile.userId !== user.userId &&
              profile.id !== user.profileId &&
              [effectiveScope, 'global', null].includes(
                profile.appScope ?? null
              )
          )
        )
      );
  }

  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Get current user profile' })
  @ApiResponse({
    status: 200,
    description: 'The current user profile has been successfully retrieved.',
  })
  @ApiResponse({ status: 404, description: 'Profile not found.' })
  @Get('me')
  async getCurrentProfile(@User() user: UserDetails) {
    if (!user.profileId) {
      throw new RpcException('No profile associated with this user');
    }
    return this.getProfileById(user.profileId, 'social');
  }

  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Get a profile by ID' })
  @ApiResponse({
    status: 200,
    description: 'The profile has been successfully retrieved.',
  })
  @ApiResponse({ status: 404, description: 'Profile not found.' })
  @Get('by-id/:id')
  async getProfileById(@Param('id') id: string, @AppScope() appScope: string) {
    try {
      const profile: ProfileDto = await firstValueFrom(
        this.client.send({ cmd: ProfileCommands.Get }, { id })
      );
      this.l.log(
        `Retrieved profile with ID: ${id}, appScope=${
          profile?.appScope ?? 'unknown'
        }`
      );
      if (!profile) {
        this.l.warn(
          `Profile not found for ID: ${id} attempting to back-fill with ai persona`
        );
        const telos: PersonaTelosDto = await firstValueFrom(
          this.telosDocsClient.send(
            { cmd: PersonaTelosCommands.FIND_ONE },
            { id }
          )
        );
        if (!telos) {
          this.l.error(`No persona found for ID: ${id}`);
          throw new RpcException(
            `Profile with ID ${id} not found and no persona available to back-fill.`
          );
        }
        const personaProfile: ProfileDto = {
          id: telos.id,
          userId: telos.id,
          profileName: telos.name,
          bio: '',
          email: `${telos.name}@optimisitic-tanuki.com`,
          avatarUrl: `assets/${telos.name}-avatar.png`,
          createdAt: new Date(),
          updatedAt: new Date(),
          appScope: appScope === 'owner-console' ? 'global' : appScope,
        };
        this.l.log(
          `Back-filled profile with ID: ${id}, appScope=${personaProfile.appScope}`
        );
        return personaProfile;
      }
      return profile;
    } catch (error) {
      this.l.error(`Error retrieving profile with ID: ${id}`, error);
      throw new RpcException(
        `Failed to retrieve profile with ID ${id}: ${error.message || error}`
      );
    }
  }

  @Get('dependents/:profileId')
  async getDependentProfile(
    @Param('profileId') profileId: string,
    @User() user: UserDetails
  ) {
    const appId = this.verifiedGuardianApp(user);
    const profile = await this.sendGuardianProfileRequest(
      ProfileCommands.GetGuardian,
      {
        profileId,
        actorUserId: user.userId,
        appId,
        operation: 'profile.view',
      }
    );
    return this.guardianProfileView(profile);
  }

  private guardianProfileView(profile: any) {
    return {
      id: profile.id,
      profileName: profile.profileName || '',
      profilePic: profile.profilePic || '',
      coverPic: profile.coverPic || '',
      bio: profile.bio || '',
      description: profile.description || '',
      location: profile.location || '',
      occupation: profile.occupation || '',
      interests: profile.interests || '',
      skills: profile.skills || '',
    };
  }

  @Put('dependents/:profileId')
  async updateDependentProfile(
    @Param('profileId') profileId: string,
    @Body() body: UpdateProfileDto & Record<string, unknown>,
    @User() user: UserDetails
  ) {
    const appId = this.verifiedGuardianApp(user);
    const raw = body as Record<string, unknown>;
    const protectedFields = [
      'id',
      'userId',
      'appScope',
      'actorUserId',
      'dependentUserId',
      'dateOfBirth',
      'ageEligibilityEndsAt',
    ];
    if (
      protectedFields.some((field) =>
        Object.prototype.hasOwnProperty.call(raw, field)
      )
    ) {
      throw new BadRequestException(
        'The profile update contains unsupported fields'
      );
    }
    const allowed = new Set<string>(GuardianProfileFields);
    if (Object.keys(raw).some((field) => !allowed.has(field))) {
      throw new BadRequestException(
        'The profile update contains unsupported fields'
      );
    }
    const updates = Object.fromEntries(
      Object.entries(raw).filter(
        ([key, value]) =>
          allowed.has(key) && (value === null || typeof value === 'string')
      )
    );
    if (Object.keys(updates).length !== Object.keys(raw).length) {
      throw new BadRequestException(
        'The profile update contains unsupported fields'
      );
    }
    const profile = await this.sendGuardianProfileRequest(
      ProfileCommands.UpdateGuardian,
      {
        profileId,
        actorUserId: user.userId,
        appId,
        operation: 'profile.manage',
        updates,
      }
    );
    return this.guardianProfileView(profile);
  }

  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Get a profile by ID (legacy)' })
  @ApiResponse({
    status: 200,
    description: 'The profile has been successfully retrieved.',
  })
  @ApiResponse({ status: 404, description: 'Profile not found.' })
  @UseGuards(AuthGuard)
  @Get('search')
  @ApiOperation({ summary: 'Search profiles by name for member lookup' })
  async searchProfiles(
    @Query('q') query: string,
    @Query('limit') limit?: string
  ) {
    const take = Math.min(
      Math.max(Number.parseInt(limit ?? '', 10) || 10, 1),
      25
    );
    if (!query?.trim()) {
      return [];
    }
    return firstValueFrom(
      this.client.send(
        { cmd: ProfileCommands.Search },
        { query: query.trim(), limit: take }
      )
    );
  }

  @Get(':id')
  async getProfileLegacy(
    @Param('id') id: string,
    @AppScope() appScope: string
  ) {
    return this.getProfileById(id, appScope);
  }

  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Update a profile by ID' })
  @ApiResponse({
    status: 200,
    description: 'The profile has been successfully updated.',
  })
  @ApiResponse({ status: 404, description: 'Profile not found.' })
  @Put(':id')
  @RequirePermissions('profile.update')
  async updateProfile(
    @Param('id') id: string,
    @Body() updateProfileDto: UpdateProfileDto,
    @User() user: UserDetails
  ) {
    if (!user?.userId || !user?.appId) {
      throw new ForbiddenException(
        'Authenticated owner and app scope are required'
      );
    }
    const profile: ProfileDto = await firstValueFrom(
      this.client.send({ cmd: ProfileCommands.Get }, { id })
    );
    if (!profile) throw new NotFoundException('Profile not found');
    const raw = updateProfileDto as UpdateProfileDto & Record<string, unknown>;
    if (raw.id && raw.id !== id) {
      throw new BadRequestException(
        'Profile ID must match the requested resource'
      );
    }
    if (
      profile.userId !== user.userId ||
      profile.appScope !== this.profileScopeForApp(user.appId) ||
      (updateProfileDto.userId && updateProfileDto.userId !== profile.userId) ||
      (Object.prototype.hasOwnProperty.call(raw, 'appScope') &&
        raw.appScope !== profile.appScope)
    ) {
      throw new ForbiddenException(
        'Cannot update a profile outside the authenticated owner and app scope'
      );
    }
    const fields = { ...updateProfileDto } as Record<string, unknown>;
    delete fields.id;
    delete fields.userId;
    delete fields.appScope;
    delete fields.actorUserId;
    delete fields.dependentUserId;
    return firstValueFrom(
      this.client.send({ cmd: ProfileCommands.Update }, { id, ...fields })
    );
  }

  private profileScopeForApp(appId: string): string {
    // Fin Commander authenticates with its app id, while profile permissions
    // and profile rows use the finance scope.
    return appId === 'fin-commander' ? 'finance' : appId;
  }

  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Delete an owned app-scoped profile by ID' })
  @ApiResponse({
    status: 501,
    description:
      'Profile deletion is unavailable until lifecycle support is implemented.',
  })
  @ApiResponse({
    status: 403,
    description:
      'The profile is outside the authenticated owner and app scope.',
  })
  @ApiResponse({ status: 404, description: 'Profile not found.' })
  @ApiResponse({
    status: 502,
    description: 'Profile ownership could not be verified.',
  })
  @Delete(':id')
  @RequirePermissions('profile.delete')
  async deleteProfile(
    @Param('id') id: string,
    @AppScope() appScope: string,
    @User() user: UserDetails
  ): Promise<never> {
    if (!user?.userId || !appScope) {
      throw new ForbiddenException(
        'Authenticated owner and app scope are required'
      );
    }

    let profile: ProfileDto;
    try {
      profile = await firstValueFrom(
        this.client.send({ cmd: ProfileCommands.Get }, { id })
      );
    } catch {
      throw new BadGatewayException('Profile ownership could not be verified');
    }

    if (!profile) {
      throw new NotFoundException('Profile not found');
    }
    if (!profile.userId || profile.userId !== user.userId) {
      throw new ForbiddenException(
        'Profile is not owned by the authenticated user'
      );
    }
    if (
      !profile.appScope ||
      profile.appScope === 'global' ||
      profile.appScope !== appScope
    ) {
      throw new ForbiddenException('Profile is outside the current app scope');
    }

    // The profile service has no supported delete handler, and dependent-data
    // retention has not been approved. Never issue the existing unhandled RPC.
    throw new NotImplementedException(
      'Profile deletion is unavailable until lifecycle support is implemented'
    );
  }

  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Get profiles by IDs' })
  @ApiResponse({
    status: 200,
    description: 'The profiles have been successfully retrieved.',
  })
  @ApiResponse({ status: 404, description: 'Profiles not found.' })
  @Post('by-ids')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { ids: { type: 'array', items: { type: 'string' } } },
      required: ['ids'],
    },
  })
  async getProfilesByIds(
    @Body() body: { ids: string[] },
    @AppScope() appScope: string
  ) {
    if (!body.ids || !Array.isArray(body.ids) || body.ids.length === 0) {
      return [];
    }
    try {
      const profiles: ProfileDto[] = await firstValueFrom(
        this.client.send({ cmd: ProfileCommands.GetAll }, {})
      );
      const filteredProfiles = profiles.filter(
        (p) =>
          body.ids.includes(p.id) &&
          (p.appScope === 'global' || p.appScope === appScope)
      );

      // For any missing profiles, back-fill with AI persona if available
      const missingIds = body.ids.filter(
        (id) => !filteredProfiles.some((p) => p.id === id)
      );
      const backfilledProfiles: ProfileDto[] = [];

      for (const id of missingIds) {
        try {
          const telos: PersonaTelosDto = await firstValueFrom(
            this.telosDocsClient.send(
              { cmd: PersonaTelosCommands.FIND_ONE },
              { id }
            )
          );
          if (telos) {
            backfilledProfiles.push({
              id: telos.id,
              userId: telos.id,
              profileName: telos.name,
              avatarUrl: `assets/${telos.name}-avatar.png`,
              email: `${telos.name}@optimisitic-tanuki.com`,
              bio: '',
              createdAt: new Date(),
              updatedAt: new Date(),
              appScope: appScope === 'owner-console' ? 'global' : appScope,
            });
          }
        } catch {
          // Silently skip missing personas
        }
      }

      return [...filteredProfiles, ...backfilledProfiles];
    } catch (error) {
      this.l.error(`Error retrieving profiles by IDs: ${body.ids}`, error);
      throw new RpcException(
        `Failed to retrieve profiles: ${error.message || error}`
      );
    }
  }

  // Removed unused project/goal endpoint stubs to reduce commented-out scaffolding. See git history if needed.

  @UseGuards(AuthGuard)
  @ApiTags('timeline')
  @ApiOperation({ summary: 'Create a new timeline' })
  @ApiResponse({
    status: 201,
    description: 'The timeline has been successfully created.',
  })
  @ApiResponse({ status: 400, description: 'Bad Request.' })
  @Post('timeline')
  createTimeline(@Body() createTimelineDto: CreateTimelineDto) {
    return this.client.send(
      { cmd: TimelineCommands.Create },
      createTimelineDto
    );
  }

  @UseGuards(AuthGuard)
  @ApiTags('timeline')
  @ApiOperation({ summary: 'Get a timeline by ID' })
  @ApiResponse({
    status: 200,
    description: 'The timeline has been successfully retrieved.',
  })
  @ApiResponse({ status: 404, description: 'Timeline not found.' })
  @Get('timeline/:id')
  getTimeline(@Param('id') id: string) {
    return this.client.send({ cmd: TimelineCommands.Get }, id);
  }

  @UseGuards(AuthGuard)
  @ApiTags('timeline')
  @ApiOperation({ summary: 'Update a timeline by ID' })
  @ApiResponse({
    status: 200,
    description: 'The timeline has been successfully updated.',
  })
  @ApiResponse({ status: 404, description: 'Timeline not found.' })
  @Put('timeline/:id')
  updateTimeline(
    @Param('id') id: string,
    @Body() updateTimelineDto: UpdateTimelineDto
  ) {
    return this.client.send(
      { cmd: TimelineCommands.Update },
      { id, ...updateTimelineDto }
    );
  }

  @UseGuards(AuthGuard)
  @ApiTags('timeline')
  @ApiOperation({ summary: 'Delete a timeline by ID' })
  @ApiResponse({
    status: 200,
    description: 'The timeline has been successfully deleted.',
  })
  @ApiResponse({ status: 404, description: 'Timeline not found.' })
  @Delete('timeline/:id')
  deleteTimeline(@Param('id') id: string) {
    return this.client.send({ cmd: TimelineCommands.Delete }, id);
  }

  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Get blocked users for a profile' })
  @ApiResponse({
    status: 200,
    description: 'The blocked users have been successfully retrieved.',
  })
  @Get(':id/blocked')
  async getBlockedUsers(
    @Param('id') profileId: string,
    @User() user: UserDetails
  ) {
    const blockerId = this.assertOwnProfileRoute(profileId, user);
    const blocked = await firstValueFrom(
      this.socialClient.send(
        { cmd: PrivacyCommands.GET_BLOCKED_USERS },
        { blockerId }
      )
    );
    return (blocked || []).map((b: any) => ({
      ...b,
      blockedProfileId: b.blockedId,
    }));
  }

  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Block a user' })
  @ApiResponse({
    status: 201,
    description: 'User has been blocked.',
  })
  @Post(':id/block')
  async blockUser(
    @Param('id') profileId: string,
    @Body() body: { blockedProfileId: string },
    @User() user: UserDetails
  ) {
    const blockerId = this.assertOwnProfileRoute(profileId, user);
    return this.socialClient.send(
      { cmd: PrivacyCommands.BLOCK_USER },
      { blockerId, blockedId: body.blockedProfileId }
    );
  }

  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Unblock a user' })
  @ApiResponse({
    status: 200,
    description: 'User has been unblocked.',
  })
  @Delete(':id/block/:blockedProfileId')
  async unblockUser(
    @Param('id') profileId: string,
    @Param('blockedProfileId') blockedProfileId: string,
    @User() user: UserDetails
  ) {
    const blockerId = this.assertOwnProfileRoute(profileId, user);
    return this.socialClient.send(
      { cmd: PrivacyCommands.UNBLOCK_USER },
      { blockerId, blockedId: blockedProfileId }
    );
  }
}
