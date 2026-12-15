import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CreateChannelSubscriptionDto } from '@optimistic-tanuki/models';
import { ChannelSubscription } from '../../entities/channel-subscription.entity';

@Injectable()
export class SubscriptionService {
  constructor(
    @InjectRepository(ChannelSubscription)
    private readonly subscriptionRepository: Repository<ChannelSubscription>
  ) {}

  async subscribe(
    createSubscriptionDto: CreateChannelSubscriptionDto
  ): Promise<ChannelSubscription> {
    const { channelId, userId, profileId } = createSubscriptionDto;
    if (!channelId || !userId || !profileId)
      throw new Error('Missing subscription identity');
    return this.subscriptionRepository.manager.transaction(async (manager) => {
      const where = { channelId, userId, profileId };
      await manager.query(
        'SELECT pg_advisory_xact_lock(hashtextextended($1,0))',
        ['video-subscription:' + channelId + ':' + profileId]
      );
      const repo = manager.getRepository(ChannelSubscription);
      return (await repo.findOne({ where })) ?? repo.save(repo.create(where));
    });
  }

  async unsubscribe(
    channelId: string,
    userId: string,
    profileId: string
  ): Promise<void> {
    if (!channelId || !profileId || !userId)
      throw new Error('Missing subscription identity');
    await this.subscriptionRepository.delete({ channelId, userId, profileId });
  }

  async findUserSubscriptions(
    userId: string,
    profileId: string
  ): Promise<ChannelSubscription[]> {
    if (!profileId || !userId) return [];
    return this.subscriptionRepository.find({
      where: { userId, profileId },
      relations: ['channel'],
    });
  }

  async findChannelSubscribers(
    channelId: string
  ): Promise<ChannelSubscription[]> {
    return this.subscriptionRepository.find({
      where: { channelId },
    });
  }

  async isSubscribed(channelId: string, userId: string): Promise<boolean> {
    const subscription = await this.subscriptionRepository.findOne({
      where: { channelId, userId },
    });
    return !!subscription;
  }
}
