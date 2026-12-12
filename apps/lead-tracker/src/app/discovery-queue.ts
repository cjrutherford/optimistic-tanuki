import { Inject, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { DiscoveryJob } from './entities/discovery-job.entity';

@Injectable()
export class DiscoveryQueue {
  constructor(
    @Inject('LEAD_TRACKER_CONNECTION') private readonly db: DataSource
  ) {}

  async metrics() {
    const [row] = await this.db.query(`SELECT count(*)::int AS depth,
      COALESCE(EXTRACT(epoch FROM now()-min("queuedAt")),0)::int AS "oldestSeconds",
      COALESCE((SELECT requests FROM lead_maps_usage WHERE day=(now() AT TIME ZONE 'UTC')::date),0) AS used
      FROM lead_discovery_jobs`);
    const limit = Number(process.env.LEAD_MAPS_DAILY_REQUEST_LIMIT);
    return {
      depth: row.depth,
      oldestSeconds: row.oldestSeconds,
      mapsPercent: limit > 0 ? Math.floor((100 * row.used) / limit) : 0,
    };
  }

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
