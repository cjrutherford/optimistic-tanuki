import { DataSource } from 'typeorm';
import {
  StatocystAccount,
  StatocystDevice,
  StatocystLibrary,
} from '../entities';

const config = {
  type: 'postgres' as const,
  host: process.env.POSTGRES_HOST || 'localhost',
  port: parseInt(process.env.POSTGRES_PORT || '5432', 10),
  username: process.env.POSTGRES_USER || 'postgres',
  password: process.env.POSTGRES_PASSWORD || 'postgres',
  database: process.env.POSTGRES_DB || 'ot_statocyst',
  entities: [StatocystAccount, StatocystDevice, StatocystLibrary],
  migrations: ['src/migrations/*.ts'],
  synchronize: false,
  logging: true,
};

export default new DataSource(config);
