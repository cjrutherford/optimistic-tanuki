import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { discoveryBudget } from './discovery-http';

@Injectable()
export class MapsClient {
  private readonly logger = new Logger(MapsClient.name);
  constructor(
    @Inject('LEAD_TRACKER_CONNECTION') private readonly db: DataSource,
    private readonly config: ConfigService
  ) {}

  async request(url: string, init: RequestInit): Promise<Response> {
    const limit = Number(this.config.get('LEAD_MAPS_DAILY_REQUEST_LIMIT'));
    if (!Number.isSafeInteger(limit) || limit <= 0 || limit > 2147483647)
      throw new Error('Maps request failed: daily budget disabled');
    discoveryBudget.reserve('google-maps');
    // Reserve before sending. A failed response can still be billed by the vendor.
    const rows: { requests: number }[] = await this.db
      .query(
        `INSERT INTO lead_maps_usage(day,requests) VALUES ((now() AT TIME ZONE 'UTC')::date,1)
    ON CONFLICT(day) DO UPDATE SET requests=lead_maps_usage.requests+1
    WHERE lead_maps_usage.requests < $1 RETURNING requests`,
        [limit]
      )
      .catch(() => {
        this.logger.error('oc_maps_budget_unavailable');
        throw new Error('Maps request failed: budget unavailable');
      });
    if (!rows.length)
      throw new Error('Maps request failed: daily budget exhausted');
    const used = rows[0].requests;
    if (used === limit || used === Math.ceil(limit * 0.8))
      this.logger.warn(
        `oc_maps_budget threshold=${
          used === limit ? 100 : 80
        } used=${used} limit=${limit}`
      );
    return fetch(url, {
      ...init,
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    });
  }
}
