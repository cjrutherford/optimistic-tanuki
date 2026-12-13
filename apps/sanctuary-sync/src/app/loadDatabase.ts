import { ConfigService } from '@nestjs/config';
import type { PostgresConnectionOptions } from 'typeorm/driver/postgres/PostgresConnectionOptions';
import { SanctuarySyncAccount } from '../entities';
import { CreateSanctuarySyncAccount1797183448751 } from '../migrations/1797183448751-CreateSanctuarySyncAccount';

export default (config: ConfigService): PostgresConnectionOptions => {
  const database = config.get<{
    host: string;
    port: number;
    username: string;
    password: string;
    database: string;
  }>('database');
  return {
    type: 'postgres',
    ...database,
    entities: [SanctuarySyncAccount],
    migrations: [CreateSanctuarySyncAccount1797183448751],
    migrationsRun: true,
  };
};
