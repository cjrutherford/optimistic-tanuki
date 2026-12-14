import { FactoryProvider } from '@nestjs/common';
import { DynamicModule, Type } from '@nestjs/common/interfaces';
import { ConfigService } from '@nestjs/config';
import {
  ClientProxy,
  ClientProxyFactory,
  Transport,
} from '@nestjs/microservices';
import { ServiceTokens } from '@optimistic-tanuki/constants';
import { TcpServiceConfig } from '../config';
import { PermissionsCacheService } from '../auth/permissions-cache.service';
import { withPermissionMutationInvalidation } from '../auth/permissions-mutation-client';
import {
  DisabledClientProxy,
  GatewayComposition,
  isServiceEnabled,
} from '@optimistic-tanuki/constants';
import {
  McpServerModule,
  ProjectPlanningMcpToolsModule,
  TelosDocsMcpToolsModule,
} from './mcp/mcp-tools.module';
import { VaultMcpToolsModule } from './mcp/vault-mcp-tools.module';

type GatewayServiceProviderDefinition = {
  token: string;
  serviceId: string;
  configKey: string;
};

// Re-exported for back-compat (specs import it from here); canonical home is
// `@optimistic-tanuki/constants` (service-composition, O24).
export { DisabledClientProxy };

const gatewayServiceProviderDefinitions: GatewayServiceProviderDefinition[] = [
  {
    token: ServiceTokens.AUTHENTICATION_SERVICE,
    serviceId: 'authentication',
    configKey: 'authentication',
  },
  {
    token: ServiceTokens.PROFILE_SERVICE,
    serviceId: 'profile',
    configKey: 'profile',
  },
  {
    token: ServiceTokens.SOCIAL_SERVICE,
    serviceId: 'social',
    configKey: 'social',
  },
  {
    token: ServiceTokens.ASSETS_SERVICE,
    serviceId: 'assets',
    configKey: 'asset',
  },
  {
    token: ServiceTokens.PROJECT_PLANNING_SERVICE,
    serviceId: 'project-planning',
    configKey: 'project_planning',
  },
  {
    token: ServiceTokens.CHAT_COLLECTOR_SERVICE,
    serviceId: 'chat-collector',
    configKey: 'chat_collector',
  },
  {
    token: ServiceTokens.TELOS_DOCS_SERVICE,
    serviceId: 'telos-docs-service',
    configKey: 'telos_docs_service',
  },
  {
    token: ServiceTokens.AI_ORCHESTRATION_SERVICE,
    serviceId: 'ai-orchestration',
    configKey: 'ai_orchestration',
  },
  {
    token: ServiceTokens.BLOG_SERVICE,
    serviceId: 'blogging',
    configKey: 'blogging',
  },
  {
    token: ServiceTokens.PERMISSIONS_SERVICE,
    serviceId: 'permissions',
    configKey: 'permissions',
  },
  {
    token: ServiceTokens.STORE_SERVICE,
    serviceId: 'store',
    configKey: 'store',
  },
  {
    token: ServiceTokens.WORKSPACE_SERVICE,
    serviceId: 'workspace',
    configKey: 'workspace',
  },
  {
    token: ServiceTokens.APP_CONFIGURATOR_SERVICE,
    serviceId: 'app-configurator',
    configKey: 'app_configurator',
  },
  {
    token: ServiceTokens.FORUM_SERVICE,
    serviceId: 'forum',
    configKey: 'forum',
  },
  {
    token: ServiceTokens.FINANCE_SERVICE,
    serviceId: 'finance',
    configKey: 'finance',
  },
  {
    token: ServiceTokens.STATOCYST_SERVICE,
    serviceId: 'statocyst',
    configKey: 'statocyst',
  },
  {
    token: ServiceTokens.SANCTUARY_SYNC_SERVICE,
    serviceId: 'sanctuary-sync',
    configKey: 'sanctuary_sync',
  },
  {
    token: ServiceTokens.WELLNESS_SERVICE,
    serviceId: 'wellness',
    configKey: 'wellness',
  },
  {
    token: ServiceTokens.CLASSIFIEDS_SERVICE,
    serviceId: 'classifieds',
    configKey: 'classifieds',
  },
  {
    token: ServiceTokens.LEAD_SERVICE,
    serviceId: 'lead-tracker',
    configKey: 'lead_tracker',
  },
  {
    token: ServiceTokens.SYSTEM_CONFIGURATOR_SERVICE,
    serviceId: 'system-configurator-api',
    configKey: 'system_configurator',
  },
  {
    token: ServiceTokens.VIDEOS_SERVICE,
    serviceId: 'videos',
    configKey: 'videos',
  },
  {
    token: ServiceTokens.LEARNING_SERVICE,
    serviceId: 'learning-service',
    configKey: 'learning_service',
  },
  {
    token: ServiceTokens.BILLING_SERVICE,
    serviceId: 'billing',
    configKey: 'billing',
  },
  {
    token: ServiceTokens.CIVIC_SERVICE,
    serviceId: 'civic',
    configKey: 'civic',
  },
  {
    token: ServiceTokens.CIVIC_BRIEFING_SERVICE,
    serviceId: 'civic-briefing',
    configKey: 'civicBriefing',
  },
  {
    token: ServiceTokens.CIVIC_CONTRIBUTIONS_SERVICE,
    serviceId: 'civic-contributions',
    configKey: 'civicContributions',
  },
  {
    token: ServiceTokens.PAYMENTS_SERVICE,
    serviceId: 'payments',
    configKey: 'payments',
  },
];

type ModuleImport = Type<any> | DynamicModule;

export const createMcpToolImports = (
  composition: GatewayComposition
): ModuleImport[] => {
  const imports: ModuleImport[] = [];
  const enableProjectPlanning = isServiceEnabled(
    composition,
    'project-planning'
  );
  const enableTelosDocs = isServiceEnabled(composition, 'telos-docs-service');
  // The vault tools are always registered. They are the only route the
  // confidential copilot has to a model and to document text, and gating them
  // on a downstream being up would mean the vault quietly losing its
  // enforcement when an unrelated service is degraded.
  const enableVault = true;

  if (!enableProjectPlanning && !enableTelosDocs && !enableVault) {
    return imports;
  }

  imports.push(McpServerModule);

  if (enableProjectPlanning) {
    imports.push(ProjectPlanningMcpToolsModule);
  }
  if (enableTelosDocs) {
    imports.push(TelosDocsMcpToolsModule);
  }
  if (enableVault) {
    imports.push(VaultMcpToolsModule);
  }

  return imports;
};

export const createGatewayServiceProviders = (
  composition: GatewayComposition
): FactoryProvider[] =>
  gatewayServiceProviderDefinitions.map((definition) => ({
    provide: definition.token,
    useFactory: (
      configService: ConfigService,
      permissionsCache?: PermissionsCacheService
    ): ClientProxy => {
      if (!isServiceEnabled(composition, definition.serviceId)) {
        return new DisabledClientProxy(definition.serviceId);
      }

      const serviceConfig = configService.get<TcpServiceConfig>(
        `services.${definition.configKey}`
      );

      // NOTE ON RESILIENCE: @nestjs/microservices' TCP *client* (v11) exposes
      // no request-timeout option, and — unlike the Redis client — it does not
      // consume `retryAttempts`/`retryDelay` (they are absent from
      // TcpClientOptions and never read by ClientTCP at runtime). The client is
      // lazy and transparently reconnects on the next `send()` after a drop, so
      // transient disconnects self-heal. Protection against a slow/hung
      // upstream service is therefore enforced at the request layer by the
      // RequestTimeoutInterceptor (RxJS `timeout`), which bounds how long any
      // gateway request will wait for a microservice reply.
      const client = ClientProxyFactory.create({
        transport: Transport.TCP,
        options: {
          host: serviceConfig.host,
          port: serviceConfig.port,
        },
      });
      return definition.token === ServiceTokens.PERMISSIONS_SERVICE &&
        permissionsCache
        ? withPermissionMutationInvalidation(client, permissionsCache)
        : client;
    },
    inject:
      definition.token === ServiceTokens.PERMISSIONS_SERVICE
        ? [ConfigService, PermissionsCacheService]
        : [ConfigService],
  }));
