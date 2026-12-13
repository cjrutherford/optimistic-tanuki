import { DataSource } from 'typeorm';
import { SanctuarySyncAccount } from '../entities';

export default new DataSource({
  type: 'postgres',
  host:
    process.env['DATABASE_HOST'] || process.env['POSTGRES_HOST'] || 'localhost',
  port: Number(
    process.env['DATABASE_PORT'] || process.env['POSTGRES_PORT'] || 5432
  ),
  username:
    process.env['DATABASE_USER'] || process.env['POSTGRES_USER'] || 'postgres',
  password:
    process.env['DATABASE_PASSWORD'] ||
    process.env['POSTGRES_PASSWORD'] ||
    'postgres',
  database:
    process.env['DATABASE_NAME'] ||
    process.env['POSTGRES_DB'] ||
    'ot_sanctuary_sync',
  entities: [SanctuarySyncAccount],
  migrations: ['src/migrations/*.ts'],
  synchronize: false,
  logging: false,
});
