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

  @MessagePattern({ cmd: AuthCommands.OAuthServerValidateAuthorize })
  validateAuthorize(@Payload() data: AuthorizeParams) {
    return this.oauth.validateAuthorizeRequest(data ?? {});
  }

  @MessagePattern({ cmd: AuthCommands.OAuthServerIssueCode })
  issueCode(
    @Payload()
    data: {
      userId: string;
      clientId: string;
      redirectUri: string;
      codeChallenge: string;
    }
  ) {
    return this.oauth.issueAuthorizationCode(data);
  }

  @MessagePattern({ cmd: AuthCommands.OAuthServerToken })
  token(@Payload() data: Record<string, unknown>) {
    return this.oauth.token(data ?? {});
  }

  @MessagePattern({ cmd: AuthCommands.OAuthServerRevoke })
  async revoke(@Payload() data: { token?: unknown; client_id?: unknown }) {
    await this.oauth.revoke(data ?? {});
    return { ok: true };
  }

  @MessagePattern({ cmd: AuthCommands.OAuthServerJwks })
  jwks() {
    return this.oauth.jwks();
  }
}
