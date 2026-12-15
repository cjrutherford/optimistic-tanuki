import { Inject, Injectable } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DailyFourEntity } from '../entities/daily-four.entity';
import { RpcException } from '@nestjs/microservices';

import { journalFields, requireProfile } from './journal-fields';

const fields = [
  'affirmation',
  'mindfulActivity',
  'gratitude',
  'plannedPleasurable',
];

export interface CreateDailyFourDto {
  affirmation: string;
  mindfulActivity: string;
  gratitude: string;
  plannedPleasurable: string;
  public?: boolean;
}

export type UpdateDailyFourDto = Partial<CreateDailyFourDto>;

@Injectable()
export class DailyFourService {
  constructor(
    @Inject(getRepositoryToken(DailyFourEntity))
    private readonly repository: Repository<DailyFourEntity>
  ) {}

  async create(
    profileId: string,
    dto: CreateDailyFourDto
  ): Promise<DailyFourEntity> {
    requireProfile(profileId);

    const entry = this.repository.create({
      ...journalFields(dto, fields, true),
      profileId,
      public: dto.public ?? false,
    });

    return this.repository.save(entry);
  }

  async findByProfileId(profileId: string): Promise<DailyFourEntity[]> {
    requireProfile(profileId);
    return this.repository.find({
      where: { profileId },
      order: { createdAt: 'DESC' },
    });
  }

  async findPublic(): Promise<DailyFourEntity[]> {
    const query = this.repository
      .createQueryBuilder('entry')
      .orderBy('entry.createdAt', 'DESC');

    query.where('entry.public = :public', { public: true });

    return query.getMany();
  }

  async update(
    id: string,
    profileId: string,
    dto: UpdateDailyFourDto
  ): Promise<DailyFourEntity> {
    requireProfile(profileId);
    if (!id) throw new RpcException('Invalid journal entry');
    const entry = await this.repository.findOne({ where: { id } });

    if (!entry) {
      throw new RpcException('DailyFour entry not found');
    }

    if (entry.profileId !== profileId) {
      throw new RpcException('Not authorized to update this entry');
    }

    Object.assign(entry, journalFields(dto, fields));
    return this.repository.save(entry);
  }

  async delete(id: string, profileId: string): Promise<void> {
    requireProfile(profileId);
    if (!id) throw new RpcException('Invalid journal entry');
    const entry = await this.repository.findOne({ where: { id } });

    if (!entry) {
      throw new RpcException('DailyFour entry not found');
    }

    if (entry.profileId !== profileId) {
      throw new RpcException('Not authorized to delete this entry');
    }

    await this.repository.remove(entry);
  }
}
