import * as yaml from 'js-yaml';
import * as fs from 'fs';
import * as path from 'path';
import 'pg';

export declare type OAuthProviderConfig = {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  scopes: string[];
  enabled: boolean;
  authorizationEndpoint: string;
  tokenEndpoint: string;
  userInfoEndpoint: string;
};

export declare type AuthConfigType = {
  listenPort: number;
  database: {
    host: string;
    port: number;
    username: string;
    password: string;
    database: string;
  };
  auth: {
    jwt_secret?: string;
    jwtSecret?: string;
  };
  oauth: {
    google?: OAuthProviderConfig;
    github?: OAuthProviderConfig;
    microsoft?: OAuthProviderConfig;
    facebook?: OAuthProviderConfig;
  };
  services?: {
    assets?: { host: string; port: number };
    videos?: { host: string; port: number };
    profile?: { host: string; port: number };
    permissions?: { host: string; port: number };
    social?: { host: string; port: number };
    forum?: { host: string; port: number };
    project_planning?: { host: string; port: number };
    workspace?: { host: string; port: number };
    app_configurator?: { host: string; port: number };
    classifieds?: { host: string; port: number };
    payments?: { host: string; port: number };
    chat_collector?: { host: string; port: number };
  };
};

const oauthProviders = ['google', 'github', 'microsoft', 'facebook'] as const;
type OAuthProviderName = (typeof oauthProviders)[number];

const oauthEnvPrefixes: Record<OAuthProviderName, string> = {
  google: 'GOOGLE',
  github: 'GITHUB',
  microsoft: 'MICROSOFT',
  facebook: 'FACEBOOK',
};

const defaultOAuthProviders: Record<
  OAuthProviderName,
  Omit<OAuthProviderConfig, 'clientId' | 'clientSecret' | 'redirectUri'>
> = {
  google: {
    enabled: false,
    scopes: ['openid', 'email', 'profile'],
    authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenEndpoint: 'https://oauth2.googleapis.com/token',
    userInfoEndpoint: 'https://openidconnect.googleapis.com/v1/userinfo',
  },
  github: {
    enabled: false,
    scopes: ['read:user', 'user:email'],
    authorizationEndpoint: 'https://github.com/login/oauth/authorize',
    tokenEndpoint: 'https://github.com/login/oauth/access_token',
    userInfoEndpoint: 'https://api.github.com/user',
  },
  microsoft: {
    enabled: false,
    scopes: ['openid', 'email', 'profile', 'User.Read'],
    authorizationEndpoint:
      'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    tokenEndpoint: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    userInfoEndpoint: 'https://graph.microsoft.com/v1.0/me',
  },
  facebook: {
    enabled: false,
    scopes: ['email', 'public_profile'],
    authorizationEndpoint: 'https://www.facebook.com/v18.0/dialog/oauth',
    tokenEndpoint: 'https://graph.facebook.com/v18.0/oauth/access_token',
    userInfoEndpoint: 'https://graph.facebook.com/v18.0/me',
  },
};

const isPlaceholderValue = (value: unknown): value is string =>
  typeof value === 'string' && value.startsWith('${') && value.endsWith('}');

const envValue = (key: string): string | undefined => {
  const value = process.env[key]?.trim();
  return value ? value : undefined;
};

const configValue = (value: string | undefined): string | undefined => {
  if (!value?.trim() || isPlaceholderValue(value.trim())) {
    return undefined;
  }
  return value;
};

const mergeOAuthProviderConfig = (
  provider: OAuthProviderName,
  config?: OAuthProviderConfig
): OAuthProviderConfig | undefined => {
  const baseConfig = {
    ...defaultOAuthProviders[provider],
    ...(config ?? {}),
  };

  const prefix = oauthEnvPrefixes[provider];
  const clientId =
    envValue(`${prefix}_CLIENT_ID`) ?? configValue(baseConfig.clientId);
  const clientSecret =
    envValue(`${prefix}_CLIENT_SECRET`) ?? configValue(baseConfig.clientSecret);
  const redirectUri =
    envValue(`${prefix}_REDIRECT_URI`) ?? configValue(baseConfig.redirectUri);

  return {
    ...baseConfig,
    clientId: clientId ?? '',
    clientSecret: clientSecret ?? '',
    redirectUri: redirectUri ?? '',
    enabled: Boolean(config && config.enabled !== false),
  };
};

const mergeOAuthConfig = (
  oauth: AuthConfigType['oauth']
): AuthConfigType['oauth'] => {
  const merged: AuthConfigType['oauth'] = {};

  for (const provider of oauthProviders) {
    const providerConfig = mergeOAuthProviderConfig(
      provider,
      oauth?.[provider]
    );
    if (providerConfig) {
      merged[provider] = providerConfig;
    }
  }

  return merged;
};

const resolveConfigPath = () => {
  const configDir = path.resolve(__dirname, './assets');
  const configuredPath = process.env.AUTHENTICATION_CONFIG_PATH?.trim();
  const candidates = configuredPath
    ? [path.resolve(configuredPath)]
    : [
        path.join(configDir, 'config.yaml'),
        path.join(configDir, 'config.yaml.sample'),
      ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  throw new Error(
    `Authentication config not found. Expected one of: ${candidates.join(', ')}`
  );
};

const loadConfig = () => {
  const configPath = resolveConfigPath();
  const configFile = fs.readFileSync(configPath, 'utf8');
  const configData = yaml.load(configFile) as AuthConfigType;

  return {
    ...configData,
    services: {
      ...configData.services,
      assets: {
        host:
          process.env.SERVICE_ASSETS_HOST ||
          configData.services?.assets?.host ||
          'assets',
        port:
          Number(process.env.SERVICE_ASSETS_PORT) ||
          configData.services?.assets?.port ||
          3005,
      },
      videos: {
        host:
          process.env.SERVICE_VIDEOS_HOST ||
          configData.services?.videos?.host ||
          'videos',
        port:
          Number(process.env.SERVICE_VIDEOS_PORT) ||
          configData.services?.videos?.port ||
          3022,
      },
      profile: {
        host:
          process.env.SERVICE_PROFILE_HOST ||
          configData.services?.profile?.host ||
          'profile',
        port:
          Number(process.env.SERVICE_PROFILE_PORT) ||
          configData.services?.profile?.port ||
          3002,
      },
      permissions: {
        host:
          process.env.SERVICE_PERMISSIONS_HOST ||
          configData.services?.permissions?.host ||
          'permissions',
        port:
          Number(process.env.SERVICE_PERMISSIONS_PORT) ||
          configData.services?.permissions?.port ||
          3012,
      },
      social: {
        host:
          process.env.SERVICE_SOCIAL_HOST ||
          configData.services?.social?.host ||
          'social',
        port:
          Number(process.env.SERVICE_SOCIAL_PORT) ||
          configData.services?.social?.port ||
          3003,
      },
      forum: {
        host:
          process.env.SERVICE_FORUM_HOST ||
          configData.services?.forum?.host ||
          'forum',
        port:
          Number(process.env.SERVICE_FORUM_PORT) ||
          configData.services?.forum?.port ||
          3015,
      },
      project_planning: {
        host:
          process.env.SERVICE_PROJECT_PLANNING_HOST ||
          configData.services?.project_planning?.host ||
          'project-planning',
        port:
          Number(process.env.SERVICE_PROJECT_PLANNING_PORT) ||
          configData.services?.project_planning?.port ||
          3006,
      },
      workspace: {
        host:
          process.env.SERVICE_WORKSPACE_HOST ||
          configData.services?.workspace?.host ||
          'workspace',
        port:
          Number(process.env.SERVICE_WORKSPACE_PORT) ||
          configData.services?.workspace?.port ||
          3024,
      },
      chat_collector: {
        host:
          process.env.SERVICE_CHAT_COLLECTOR_HOST ||
          configData.services?.chat_collector?.host ||
          'chat-collector',
        port:
          Number(process.env.SERVICE_CHAT_COLLECTOR_PORT) ||
          configData.services?.chat_collector?.port ||
          3007,
      },
      classifieds: {
        host:
          process.env.SERVICE_CLASSIFIEDS_HOST ||
          configData.services?.classifieds?.host ||
          'classifieds',
        port:
          Number(process.env.SERVICE_CLASSIFIEDS_PORT) ||
          configData.services?.classifieds?.port ||
          3017,
      },
      payments: {
        host:
          process.env.SERVICE_PAYMENTS_HOST ||
          configData.services?.payments?.host ||
          'payments',
        port:
          Number(process.env.SERVICE_PAYMENTS_PORT) ||
          configData.services?.payments?.port ||
          3004,
      },
      app_configurator: {
        host:
          process.env.SERVICE_APP_CONFIGURATOR_HOST ||
          configData.services?.app_configurator?.host ||
          'app-configurator',
        port:
          Number(process.env.SERVICE_APP_CONFIGURATOR_PORT) ||
          configData.services?.app_configurator?.port ||
          3014,
      },
    },
    database: {
      ...configData.database,
      host: process.env.POSTGRES_HOST || configData.database.host,
      port: Number(process.env.POSTGRES_PORT || configData.database.port),
      database: process.env.POSTGRES_DB || configData.database.database,
      password: process.env.POSTGRES_PASSWORD || configData.database.password,
      username: process.env.POSTGRES_USER || configData.database.username,
    },
    auth: {
      jwt_secret:
        process.env.JWT_SECRET ||
        configData.auth.jwt_secret ||
        configData.auth.jwtSecret,
    },
    oauth: mergeOAuthConfig(configData.oauth),
  };
};

export default loadConfig;
