import { Inject, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { DiscoveryJob } from './entities/discovery-job.entity';

@Injectable()
export class DiscoveryQueue {
  constructor(
    @Inject('LEAD_TRACKER_CONNECTION') private readonly db: DataSource
  ) {}

  async submit(topicId: string): Promise<void> {
    await this.db
      .createQueryBuilder()
      .insert()
      .into(DiscoveryJob)
      .values({ topicId })
      .orIgnore()
      .execute();
  }

  pending(topicId: string) {
    return this.db.getRepository(DiscoveryJob).existsBy({ topicId });
  }

  // Keep the claim on a separate row from the topic. A lost connection rolls
  // back the acknowledgement and releases the claim to another worker.
  take(process: (job: DiscoveryJob) => Promise<void>): Promise<boolean> {
    return this.db.transaction(async (manager) => {
      const jobs = manager.getRepository(DiscoveryJob);
      const job = await jobs
        .createQueryBuilder('job')
        .orderBy('job.queuedAt', 'ASC')
        .addOrderBy('job.topicId', 'ASC')
        .setLock('pessimistic_write')
        .setOnLocked('skip_locked')
        .limit(1)
        .getOne();
      if (!job) return false;
      await process(job);
      await jobs.delete({ topicId: job.topicId });
      return true;
    });
  }
}
