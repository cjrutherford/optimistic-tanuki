import { AccountDeletionOperationEntity } from '../account-deletion/account-deletion-operation.entity';
import { AccountDeletionWriteFenceEntity } from '@optimistic-tanuki/storage';
import { DataSource } from 'typeorm';
import fs from 'fs';
import path from 'path';
import * as yaml from 'js-yaml';
import { KeyDatum } from '../key-data/entities/key-datum.entity';
import { TokenEntity } from '../tokens/entities/token.entity';
import { UserEntity } from '../user/entities/user.entity';
import { OAuthAuthorizationCodeEntity } from '../oauth-server/entities/oauth-authorization-code.entity';
import { OAuthDeviceCodeEntity } from '../oauth-server/entities/oauth-device-code.entity';
import { OAuthRefreshTokenEntity } from '../oauth-server/entities/oauth-refresh-token.entity';
import { OAuthProviderEntity } from '../oauth-providers/entities/oauth-provider.entity';
import { AuthActionTokenEntity } from '../email-auth/entities/auth-action-token.entity';
import { GuardianPermissionEntity } from '../guardian-permissions/entities/guardian-permission.entity';
import { GuardianPolicyNoticeEntity } from '../guardian-permissions/entities/guardian-policy-notice.entity';
import { AccountExportJobEntity } from '../account-export-jobs/entities/account-export-job.entity';

const resolveConfigPath = () => {
  const candidates = [
    path.resolve('./src/assets/config.yaml'),
    path.resolve('./src/assets/config.yaml.sample'),
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  throw new Error(
    `Authentication staticDatabase config not found. Expected one of: ${candidates.join(
      ', '
    )}`
  );
};

const config = yaml.load(
  fs.readFileSync(resolveConfigPath(), 'utf8')
) as Record<string, any>;
const {
  database: {
    host: configHost, // Renamed to avoid conflict
    port: configPort,
    username: configUsername,
    password: configPassword,
    name: configName, // Renamed to avoid conflict
    database: configDatabase, // Renamed to avoid conflict
  },
} = config;

// Use environment variable for host if available, otherwise use configHost
const host = process.env.POSTGRES_HOST || configHost;
const port = Number(process.env.POSTGRES_PORT || configPort);
const username = process.env.POSTGRES_USER || configUsername;
const password = process.env.POSTGRES_PASSWORD || configPassword;
// Use environment variable for database name if available, otherwise use configDatabase or configName
const database = process.env.POSTGRES_DB || configDatabase || configName;

const entities = [
  KeyDatum,
  UserEntity,
  TokenEntity,
  OAuthProviderEntity,
  AuthActionTokenEntity,
  GuardianPermissionEntity,
  GuardianPolicyNoticeEntity,
  AccountExportJobEntity,
  AccountDeletionOperationEntity,
  AccountDeletionWriteFenceEntity,
  OAuthAuthorizationCodeEntity,
  OAuthRefreshTokenEntity,
  OAuthDeviceCodeEntity,
];

console.log(
  `Using database configuration: host=${host}, port=${port}, username=${username}, database=${database}`
);
const staticSource = new DataSource({
  type: 'postgres',
  host: host, // Use the potentially overridden host
  port,
  username,
  password,
  database: database, // Use the potentially overridden database name
  entities,
  migrations: ['./migrations/*.ts'],
});
export default staticSource;
