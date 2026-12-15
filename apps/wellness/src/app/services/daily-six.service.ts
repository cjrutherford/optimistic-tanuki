import { Inject, Injectable } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DailySixEntity } from '../entities/daily-six.entity';
import { RpcException } from '@nestjs/microservices';

import { journalFields, requireProfile } from './journal-fields';

const fields = [
  'affirmation',
  'plannedPleasurable',
  'judgement',
  'nonJudgement',
  'mindfulActivity',
  'gratitude',
];

export interface CreateDailySixDto {
  affirmation: string;
  plannedPleasurable: string;
  judgement: string;
  nonJudgement: string;
  mindfulActivity: string;
  gratitude: string;
  public?: boolean;
}

export type UpdateDailySixDto = Partial<CreateDailySixDto>;

@Injectable()
export class DailySixService {
  constructor(
    @Inject(getRepositoryToken(DailySixEntity))
    private readonly repository: Repository<DailySixEntity>
  ) {}

  async create(
    profileId: string,
    dto: CreateDailySixDto
  ): Promise<DailySixEntity> {
    requireProfile(profileId);

    const entry = this.repository.create({
      ...journalFields(dto, fields, true),
      profileId,
      public: dto.public ?? false,
    });

    return this.repository.save(entry);
  }

  async findByProfileId(profileId: string): Promise<DailySixEntity[]> {
    requireProfile(profileId);
    return this.repository.find({
      where: { profileId },
      order: { createdAt: 'DESC' },
    });
  }

  async findPublic(): Promise<DailySixEntity[]> {
    const query = this.repository
      .createQueryBuilder('entry')
      .orderBy('entry.createdAt', 'DESC');

    query.where('entry.public = :public', { public: true });

    return query.getMany();
  }

  async update(
    id: string,
    profileId: string,
    dto: UpdateDailySixDto
  ): Promise<DailySixEntity> {
    requireProfile(profileId);
    if (!id) throw new RpcException('Invalid journal entry');
    const entry = await this.repository.findOne({ where: { id } });

    if (!entry) {
      throw new RpcException('DailySix entry not found');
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
      throw new RpcException('DailySix entry not found');
    }

    if (entry.profileId !== profileId) {
      throw new RpcException('Not authorized to delete this entry');
    }

    await this.repository.remove(entry);
  }
}
