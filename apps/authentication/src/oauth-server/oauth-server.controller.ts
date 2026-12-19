import { TunerCommands } from '@optimistic-tanuki/constants';
import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { AuthCommands } from '@optimistic-tanuki/constants';
import { AppService } from '../app/app.service';
import { AuthorizeParams, OAuthServerService } from './oauth-server.service';

@Controller()
export class OAuthServerController {
  constructor(
    private readonly oauth: OAuthServerService,
    private readonly app: AppService
  ) {}

  @MessagePattern({ cmd: AuthCommands.OAuthServerPasswordStep })
  passwordStep(@Payload() data: { email: string; password: string }) {
    return this.app.oauthPasswordStep(data.email, data.password);
  }

  @MessagePattern({ cmd: AuthCommands.OAuthServerMfaStep })
  mfaStep(@Payload() data: { userId: string; token: string }) {
    return this.app.oauthMfaStep(data.userId, data.token);
  }

  @MessagePattern({ cmd: TunerCommands.manage })
  manage(@Payload() data: { account: string; owner: string; body: any }) {
    return this.oauth.manageTuner(data);
  }

  @MessagePattern({ cmd: AuthCommands.OAuthServerValidateAuthorize })
  validateAuthorize(@Payload() data: AuthorizeParams) {
    return this.oauth.validateRegistered(data ?? {});
  }

  @MessagePattern({ cmd: AuthCommands.OAuthServerIssueCode })
  issueCode(
    @Payload()
    data: Parameters<OAuthServerService['issueAuthorizationCode']>[0]
  ) {
    return this.oauth.issueAuthorizationCode(data);
  }

  @MessagePattern({ cmd: AuthCommands.OAuthServerToken })
  token(@Payload() data: Record<string, unknown>) {
    return this.oauth.token(data ?? {});
  }

  @MessagePattern({ cmd: AuthCommands.OAuthServerDeviceCode })
  deviceCode(
    @Payload()
    data: Parameters<OAuthServerService['createDeviceCode']>[0]
  ) {
    return this.oauth.createDeviceCode(data ?? {});
  }

  @MessagePattern({ cmd: AuthCommands.OAuthServerDeviceLookup })
  deviceLookup(@Payload() data: { user_code?: unknown }) {
    return this.oauth.lookupDeviceCode(data ?? {});
  }

  @MessagePattern({ cmd: AuthCommands.OAuthServerDeviceDecide })
  deviceDecide(
    @Payload()
    data: {
      user_code?: unknown;
      userId?: unknown;
      approve?: unknown;
      owner?: unknown;
      listed?: unknown;
    }
  ) {
    return this.oauth.decideDeviceCode(data ?? {});
  }

  @MessagePattern({ cmd: AuthCommands.OAuthServerRevoke })
  async revoke(@Payload() data: { token?: unknown; client_id?: unknown }) {
    await this.oauth.revoke(data ?? {});
    return { ok: true };
  }

  @MessagePattern({ cmd: AuthCommands.SanctuaryActor })
  sanctuaryActor(@Payload() data: { token: string }) {
    return this.oauth.sanctuaryActor(data.token);
  }

  @MessagePattern({ cmd: AuthCommands.OAuthStatocystActor })
  statocystActor(@Payload() data: { token: string }) {
    return this.oauth.statocystActor(data.token);
  }

  @MessagePattern({ cmd: AuthCommands.OAuthServerJwks })
  jwks() {
    return this.oauth.jwks();
  }
}
