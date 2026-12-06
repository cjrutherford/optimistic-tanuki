import { ConfigService } from '@nestjs/config';
import { PostgresConnectionOptions } from 'typeorm/driver/postgres/PostgresConnectionOptions';
import {
  StatocystAccount,
  StatocystDevice,
  StatocystLibrary,
} from '../entities';
import { InitStatocyst1796578922125 } from '../migrations/1796578922125-InitStatocyst';

const loadDatabase = (config: ConfigService) => {
  const database = config.get('database');
  const ormConfig: PostgresConnectionOptions = {
    type: 'postgres',
    host: database.host,
    port: database.port,
    username: database.username,
    password: database.password,
    database: database.database,
    entities: [StatocystAccount, StatocystDevice, StatocystLibrary],
    migrations: [InitStatocyst1796578922125],
    migrationsRun: true,
  };
  return ormConfig;
};

export default loadDatabase;
