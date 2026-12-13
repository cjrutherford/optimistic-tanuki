import * as fs from 'node:fs';
import * as path from 'node:path';
import * as yaml from 'js-yaml';

export type SanctuarySyncConfig = {
  listenPort: number;
  database: {
    host: string;
    port: number;
    username: string;
    password: string;
    database: string;
  };
};

const loadConfig = (): SanctuarySyncConfig => {
  const configPath = path.resolve(__dirname, './assets/config.yaml');
  const config = yaml.load(
    fs.readFileSync(configPath, 'utf8')
  ) as SanctuarySyncConfig;
  const env = process.env;
  if (env['LISTEN_PORT']) config.listenPort = parseInt(env['LISTEN_PORT'], 10);
  if (env['DATABASE_HOST']) config.database.host = env['DATABASE_HOST'];
  if (env['DATABASE_PORT'])
    config.database.port = parseInt(env['DATABASE_PORT'], 10);
  if (env['DATABASE_USER']) config.database.username = env['DATABASE_USER'];
  if (env['DATABASE_PASSWORD'])
    config.database.password = env['DATABASE_PASSWORD'];
  if (env['DATABASE_NAME']) config.database.database = env['DATABASE_NAME'];
  return config;
};

export default loadConfig;
