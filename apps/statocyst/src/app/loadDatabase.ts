import { ConfigService } from '@nestjs/config';
import { PostgresConnectionOptions } from 'typeorm/driver/postgres/PostgresConnectionOptions';
import {
  StatocystAccount,
  StatocystDevice,
  StatocystLibrary,
} from '../entities';
import { MusicState1798825765432 } from '../migrations/1798825765432-MusicState';
import { AccountPlaylists1797090677634 } from '../migrations/1797090677634-AccountPlaylists';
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
    migrations: [
      InitStatocyst1796578922125,
      AccountPlaylists1797090677634,
      MusicState1798825765432,
    ],
    migrationsRun: true,
  };
  return ormConfig;
};

export default loadDatabase;
