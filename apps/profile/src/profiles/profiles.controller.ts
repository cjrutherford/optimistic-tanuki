import { Controller, Logger } from '@nestjs/common';
import { FindOneOptions, FindManyOptions } from 'typeorm';
import { Profile, BlogRole } from '../profiles/entities/profile.entity';
import { ProfileService } from '../app/profile.service';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { ProfileCommands } from '@optimistic-tanuki/constants';
import { CreateProfileDto, UpdateProfileDto } from '@optimistic-tanuki/models';
import {
  GuardianConsoleProfileRequestDto,
  GuardianProfileRequestDto,
  AccountProfileOwnershipRequest,
} from '@optimistic-tanuki/profile-contracts';

@Controller('profiles')
export class ProfilesController {
  constructor(
    private readonly profileService: ProfileService,
    private readonly logger: Logger
  ) {}

  @MessagePattern({ cmd: ProfileCommands.CheckAccountProfileOwnership })
  checkAccountProfileOwnership(
    @Payload() request: AccountProfileOwnershipRequest
  ) {
    return this.profileService.checkAccountProfileOwnership(request);
  }

  @MessagePattern({ cmd: ProfileCommands.ResolveAccountBindings })
  resolveAccountBindings(@Payload() request: { profileIds: string[] }) {
    return this.profileService.resolveAccountBindings(request);
  }

  @MessagePattern({ cmd: ProfileCommands.Create })
  async createProfile(@Payload() createProfileDto: CreateProfileDto) {
    return await this.profileService.create(createProfileDto);
  }

  @MessagePattern({ cmd: ProfileCommands.Get })
  async getProfile(
    @Payload()
    data: {
      id?: string;
      userId?: string;
      appScope?: string;
      query?: FindOneOptions<Profile>;
    }
  ) {
    this.logger.debug('getProfile called with data:', JSON.stringify(data));
    // Support both id-based lookup and userId+appScope lookup
    if (data.userId) {
      return await this.profileService.findByUserIdAndAppScope(
        data.userId,
        data.appScope || 'global'
      );
    } else if (data.id) {
      return await this.profileService.findOne(data.id, data.query || {});
    }
    throw new Error('Must provide either id or userId to get profile');
  }

  @MessagePattern({ cmd: ProfileCommands.GetGuardianConsoleProfile })
  getGuardianConsoleProfile(@Payload() data: GuardianConsoleProfileRequestDto) {
    return this.profileService.getGuardianConsoleProfile(
      data.userId,
      data.appScope
    );
  }

  @MessagePattern({ cmd: ProfileCommands.GetAll })
  async getAllProfiles(@Payload() query: FindManyOptions<Profile>) {
    return await this.profileService.findAll(query || {});
  }

  @MessagePattern({ cmd: ProfileCommands.Search })
  async searchProfiles(
    @Payload()
    data: {
      query?: string;
      excludeIds?: string[];
      appScope?: string;
      limit?: number;
      offset?: number;
    }
  ) {
    return await this.profileService.searchProfiles(data || {});
  }

  @MessagePattern({ cmd: ProfileCommands.Update })
  async updateProfile(@Payload() data: UpdateProfileDto) {
    // id travels in the TCP payload (gateway sends { id, ...dto }); the
    // contracts type keeps it optional because gateway bodies omit it.
    const id = data.id as string;
    return await this.profileService.update(id, { ...data, id });
  }

  @MessagePattern({ cmd: ProfileCommands.GetGuardian })
  async getGuardianProfile(@Payload() request: GuardianProfileRequestDto) {
    return this.profileService.getGuardianProfile(request);
  }

  @MessagePattern({ cmd: ProfileCommands.UpdateGuardian })
  async updateGuardianProfile(@Payload() request: GuardianProfileRequestDto) {
    return this.profileService.updateGuardianProfile(request);
  }

  @MessagePattern({ cmd: ProfileCommands.SetBlogRole })
  async setBlogRole(
    @Payload() data: { profileId: string; blogRole: BlogRole }
  ) {
    return await this.profileService.setBlogRole(data.profileId, data.blogRole);
  }

  @MessagePattern({ cmd: ProfileCommands.GetBlogRole })
  async getBlogRole(@Payload() userId: string) {
    return await this.profileService.getBlogRole(userId);
  }
}
