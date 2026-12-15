import * as fs from 'fs';
import * as yaml from 'js-yaml';

import { TcpClientOptions, Transport } from '@nestjs/microservices';

import path from 'path';

const oauthProviders = ['google', 'github', 'microsoft', 'facebook'] as const;
type OAuthProviderName = (typeof oauthProviders)[number];

type GatewayOAuthProviderConfig = {
  clientId?: string;
  clientSecret?: string;
  redirectUri?: string;
  scopes?: string[];
  enabled?: boolean;
  authorizationEndpoint?: string;
  tokenEndpoint?: string;
  userInfoEndpoint?: string;
};

type GatewayOAuthAppOverride = {
  domain?: string;
} & Partial<Record<OAuthProviderName, GatewayOAuthProviderConfig>>;

type GatewayOAuthConfig = Partial<
  Record<OAuthProviderName, GatewayOAuthProviderConfig>
> & {
  apps?: GatewayOAuthAppOverride[];
};

const oauthEnvPrefixes: Record<OAuthProviderName, string> = {
  google: 'GOOGLE',
  github: 'GITHUB',
  microsoft: 'MICROSOFT',
  facebook: 'FACEBOOK',
};

const clientInterfaceOauthEnvPrefixes: Record<OAuthProviderName, string> = {
  google: 'CI_GOOGLE',
  github: 'CI_GITHUB',
  microsoft: 'CI_MICROSOFT',
  facebook: 'CI_FACEBOOK',
};

const defaultOAuthProviders: Record<
  OAuthProviderName,
  GatewayOAuthProviderConfig
> = {
  google: {
    scopes: ['openid', 'email', 'profile'],
    authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenEndpoint: 'https://oauth2.googleapis.com/token',
    userInfoEndpoint: 'https://openidconnect.googleapis.com/v1/userinfo',
  },
  github: {
    scopes: ['read:user', 'user:email'],
    authorizationEndpoint: 'https://github.com/login/oauth/authorize',
    tokenEndpoint: 'https://github.com/login/oauth/access_token',
    userInfoEndpoint: 'https://api.github.com/user',
  },
  microsoft: {
    scopes: ['openid', 'email', 'profile', 'User.Read'],
    authorizationEndpoint:
      'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    tokenEndpoint: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    userInfoEndpoint: 'https://graph.microsoft.com/v1.0/me',
  },
  facebook: {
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

const envNumber = (key: string): number | undefined => {
  const value = envValue(key);
  if (value === undefined) {
    return undefined;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
};

const configValue = (value: string | undefined): string | undefined => {
  if (!value?.trim() || isPlaceholderValue(value.trim())) {
    return undefined;
  }
  return value;
};

const hasOAuthProviderConfigValues = (
  config?: GatewayOAuthProviderConfig
): boolean => {
  if (!config) {
    return false;
  }

  return Boolean(
    configValue(config.clientId) ||
      configValue(config.clientSecret) ||
      configValue(config.redirectUri) ||
      config.scopes?.length ||
      configValue(config.authorizationEndpoint) ||
      configValue(config.tokenEndpoint) ||
      configValue(config.userInfoEndpoint) ||
      config.enabled !== undefined
  );
};

const mergeOAuthProviderConfig = (
  provider: OAuthProviderName,
  config?: GatewayOAuthProviderConfig,
  prefixOverrides?: Record<OAuthProviderName, string>,
  includeDefaults = true
): GatewayOAuthProviderConfig | undefined => {
  const baseConfig = {
    ...(includeDefaults ? defaultOAuthProviders[provider] : {}),
    ...(config ?? {}),
  };

  const prefix = (prefixOverrides || oauthEnvPrefixes)[provider];
  const clientId =
    envValue(`${prefix}_CLIENT_ID`) ?? configValue(baseConfig.clientId);
  const clientSecret =
    envValue(`${prefix}_CLIENT_SECRET`) ?? configValue(baseConfig.clientSecret);
  const redirectUri =
    envValue(`${prefix}_REDIRECT_URI`) ?? configValue(baseConfig.redirectUri);
  const authorizationEndpoint =
    envValue(`${prefix}_AUTHORIZATION_ENDPOINT`) ??
    configValue(baseConfig.authorizationEndpoint);
  const tokenEndpoint =
    envValue(`${prefix}_TOKEN_ENDPOINT`) ??
    configValue(baseConfig.tokenEndpoint);
  const userInfoEndpoint =
    envValue(`${prefix}_USER_INFO_ENDPOINT`) ??
    configValue(baseConfig.userInfoEndpoint);

  if (
    !hasOAuthProviderConfigValues(baseConfig) &&
    !clientId &&
    !clientSecret &&
    !redirectUri
  ) {
    return undefined;
  }

  return {
    ...baseConfig,
    clientId,
    clientSecret,
    redirectUri,
    authorizationEndpoint,
    tokenEndpoint,
    userInfoEndpoint,
    enabled: baseConfig.enabled !== false && Boolean(clientId && clientSecret),
  };
};

const mergeOAuthAppOverride = (
  appOverride: GatewayOAuthAppOverride
): GatewayOAuthAppOverride => {
  const merged: GatewayOAuthAppOverride = {
    domain:
      envValue('CLIENT_INTERFACE_DOMAIN') ?? configValue(appOverride.domain),
  };

  for (const provider of oauthProviders) {
    const providerConfig = mergeOAuthProviderConfig(
      provider,
      appOverride[provider],
      clientInterfaceOauthEnvPrefixes,
      false
    );
    if (providerConfig) {
      merged[provider] = providerConfig;
    }
  }

  return merged;
};

const mergeOAuthConfig = (
  oauth?: GatewayOAuthConfig
): GatewayOAuthConfig | undefined => {
  const source = oauth ?? {};
  const merged: GatewayOAuthConfig = {};

  for (const provider of oauthProviders) {
    const providerConfig = mergeOAuthProviderConfig(provider, source[provider]);
    if (providerConfig) {
      merged[provider] = providerConfig;
    }
  }

  const appOverrides = (source.apps || [])
    .map((entry) => mergeOAuthAppOverride(entry))
    .filter((entry) => {
      if (entry.domain) {
        return true;
      }

      return oauthProviders.some((provider) => {
        const providerConfig = entry[provider];
        return Boolean(
          providerConfig?.clientId ||
            providerConfig?.clientSecret ||
            providerConfig?.redirectUri
        );
      });
    });

  if (appOverrides.length > 0) {
    merged.apps = appOverrides;
  }

  return Object.keys(merged).length > 0 ? merged : undefined;
};

export type TcpServiceConfig = {
  name:
    | 'authentication'
    | 'profile'
    | 'social'
    | 'tasks'
    | 'project_planning'
    | 'asset'
    | 'chat_collector'
    | 'telos_docs_service'
    | 'ai_orchestration'
    | 'blogging'
    | 'permissions'
    | 'app_configurator'
    | 'store'
    | 'forum'
    | 'finance'
    | 'statocyst'
    | 'sanctuary_sync'
    | 'wellness'
    | 'classifieds'
    | 'payments'
    | 'lead_tracker'
    | 'system_configurator'
    | 'videos'
    | 'learning_service'
    | 'billing';
  transport: Transport;
  options: TcpClientOptions;
  host: string;
  port: number;
};

export type PermissionsCacheConfig = {
  provider: 'memory' | 'file' | 'redis';
  ttl?: number;
  maxSize?: number;
  cacheDir?: string;
  redis?: {
    host?: string;
    port?: number;
    password?: string;
    db?: number;
    keyPrefix?: string;
  };
};

export type ContactLeadRoutingEntry = {
  notificationEmail?: string;
  profileId?: string;
  sourceLabel?: string;
};

export type VaultModelConfig = {
  ollama?: { baseUrl?: string };
  model?: {
    name?: string;
    numCtx?: number;
    temperature?: number;
    timeoutMs?: number;
  };
};

export type ContactLeadRoutingConfig = {
  defaultProfileId?: string;
  appScopes?: Record<string, ContactLeadRoutingEntry>;
};

export type Config = {
  listenPort: number;
  auth?: {
    jwtSecret?: string;
  };
  payments?: {
    webhookSecret?: string;
  };
  oauth?: GatewayOAuthConfig;
  permissions?: {
    cache?: PermissionsCacheConfig;
  };
  contactLeads?: ContactLeadRoutingConfig;
  vault?: VaultModelConfig;
  services: {
    asset: TcpServiceConfig;
    authentication: TcpServiceConfig;
    profile: TcpServiceConfig;
    social: TcpServiceConfig;
    tasks: TcpServiceConfig;
    project_planning: TcpServiceConfig;
    chat_collector: TcpServiceConfig;
    telos_docs_service: TcpServiceConfig;
    ai_orchestration: TcpServiceConfig;
    blogging: TcpServiceConfig;
    permissions: TcpServiceConfig;
    app_configurator: TcpServiceConfig;
    store: TcpServiceConfig;
    workspace: TcpServiceConfig;
    forum: TcpServiceConfig;
    finance: TcpServiceConfig;
    statocyst: TcpServiceConfig;
    sanctuary_sync: TcpServiceConfig;
    wellness: TcpServiceConfig;
    classifieds: TcpServiceConfig;
    payments: TcpServiceConfig;
    lead_tracker: TcpServiceConfig;
    system_configurator: TcpServiceConfig;
    videos: TcpServiceConfig;
    learning_service: TcpServiceConfig;
    billing: TcpServiceConfig;
    civic: TcpServiceConfig;
  };
};

export const loadConfig = (): Config => {
  const configPath = process.env.GATEWAY_CONFIG_PATH?.trim()
    ? path.resolve(process.env.GATEWAY_CONFIG_PATH)
    : path.resolve(__dirname, './assets/config.yaml');
  const fileContents = fs.readFileSync(configPath, 'utf8');
  const config = yaml.load(fileContents) as Config;

  if (process.env.LISTEN_PORT) {
    config.listenPort = parseInt(process.env.LISTEN_PORT, 10);
  }

  if (process.env.JWT_SECRET) {
    config.auth = {
      ...config.auth,
      jwtSecret: process.env.JWT_SECRET,
    };
  }

  // Resolve the Lemon Squeezy webhook signing secret from the environment,
  // falling back to the yaml value. Unresolved placeholders (e.g. an
  // unset ${LEMON_SQUEEZY_WEBHOOK_SECRET}) are treated as missing so the
  // webhook receiver fails closed instead of trusting a placeholder string.
  const webhookSecret =
    envValue('LEMON_SQUEEZY_WEBHOOK_SECRET') ??
    configValue(config.payments?.webhookSecret);
  config.payments = {
    ...config.payments,
    webhookSecret,
  };

  config.oauth = mergeOAuthConfig(config.oauth);

  // The vault's model endpoint is environment-supplied and has no host in
  // source. It used to carry a hardcoded tailnet address, which made the air gap
  // a property of one machine rather than a rule, and left the deployment
  // pointed at a specific private address that no test could see.
  //
  // An unset or unresolved placeholder resolves to undefined rather than to the
  // literal string, so the air gap refuses the request instead of dialling a
  // hostname called "${VAULT_OLLAMA_BASE_URL}".
  const vault = config.vault ?? {};
  const baseUrl =
    envValue('VAULT_OLLAMA_BASE_URL') ?? configValue(vault.ollama?.baseUrl);
  config.vault = {
    ...vault,
    ollama: { ...(vault.ollama ?? {}), baseUrl },
    model: {
      ...(vault.model ?? {}),
      name: envValue('VAULT_OLLAMA_MODEL') ?? vault.model?.name,
      numCtx: envNumber('VAULT_OLLAMA_NUM_CTX') ?? vault.model?.numCtx,
      temperature:
        envNumber('VAULT_OLLAMA_TEMPERATURE') ?? vault.model?.temperature,
      timeoutMs: envNumber('VAULT_OLLAMA_TIMEOUT_MS') ?? vault.model?.timeoutMs,
    },
  };

  const serviceKeys = Object.keys(config.services) as Array<
    keyof Config['services']
  >;
  serviceKeys.forEach((key) => {
    const envHostKey = `${key.toUpperCase()}_HOST`;
    const envPortKey = `${key.toUpperCase()}_PORT`;

    if (process.env[envHostKey]) {
      config.services[key].host = process.env[envHostKey] as string;
    }

    if (process.env[envPortKey]) {
      const port = parseInt(process.env[envPortKey] as string, 10);
      config.services[key].port = port;
    }
  });

  return config;
};
