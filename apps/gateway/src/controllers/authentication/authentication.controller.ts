import {
  sessionCookieOptions,
  issuedSessionCookieOptions,
} from '../../auth/session-policy';
import {
  Body,
  Controller,
  Get,
  ForbiddenException,
  Inject,
  Post,
  HttpException,
  HttpStatus,
  Logger,
  UseGuards,
  Headers,
  Req,
  HttpCode,
  Res,
} from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import {
  CreateProfileDto,
  EnableMultiFactorRequest,
  LoginRequest,
  ProfileDto,
  RegisterRequest,
  ResetPasswordRequest,
  ValidateTokenRequest,
} from '@optimistic-tanuki/models';
import { firstValueFrom } from 'rxjs';
import validator from 'validator';
import {
  AuthCommands,
  ProfileCommands,
  ServiceTokens,
} from '@optimistic-tanuki/constants';
import { AppScope } from '../../decorators/appscope.decorator';
import {
  RoleInitBuilder,
  RoleInitService,
} from '@optimistic-tanuki/permission-lib';
import {
  LoginAccountBootstrapService,
  RegisterAccountBootstrapService,
} from '@optimistic-tanuki/auth-feature-account-bootstrap';

import { Throttle } from '@nestjs/throttler';
import { AuthGuard } from '../../auth/auth.guard';
import { User, UserDetails } from '../../decorators/user.decorator';
import type {
  AppRegistry,
  AppRegistration,
} from '@optimistic-tanuki/app-registry-backend';
import { isApprovedAuthEmailSender } from '@optimistic-tanuki/app-registry-backend';
import { GATEWAY_APP_REGISTRY } from '../registry/registry.controller';
import { Public } from '../../decorators/public.decorator';
import { ageAtRegistration } from './age-at-registration';
import type { Request, Response } from 'express';

type EmailActionPurpose = 'verification' | 'password-reset' | 'magic-link';

/**
 * Resolves a throttle limit from an environment variable, falling back to a
 * production-safe default. This lets E2E/load environments raise the limit
 * (e.g. THROTTLE_LOGIN_LIMIT) without shipping absurd defaults to production.
 */
const throttleLimitFromEnv = (envKey: string, fallback: number): number => {
  const raw = process.env[envKey];
  const parsed = raw === undefined || raw === '' ? NaN : Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const AUTH_THROTTLE_TTL = throttleLimitFromEnv('THROTTLE_AUTH_TTL', 60000);
const LOGIN_BOOTSTRAP_TIMEOUT_MS = 5000;

// Credential-sensitive route throttles. Defaults are intentionally strict to
// blunt brute-force / credential-stuffing; each is env-overridable for E2E.
//
// IMPORTANT: overrides must be keyed to a throttler NAME configured in the
// gateway's ThrottlerModule (`short`/`medium`/`long` in app.module.ts). The
// guard only consults metadata for configured names, so `{ default: ... }`
// is silently ignored here. We override `long` (the 60s window throttler).
const LOGIN_THROTTLE = {
  long: {
    limit: throttleLimitFromEnv('THROTTLE_LOGIN_LIMIT', 10),
    ttl: AUTH_THROTTLE_TTL,
  },
};
const PASSWORD_RESET_THROTTLE = {
  long: {
    limit: throttleLimitFromEnv('THROTTLE_PASSWORD_RESET_LIMIT', 10),
    ttl: AUTH_THROTTLE_TTL,
  },
};
const MFA_THROTTLE = {
  long: {
    limit: throttleLimitFromEnv('THROTTLE_MFA_LIMIT', 10),
    ttl: AUTH_THROTTLE_TTL,
  },
};
const EMAIL_CONFIRM_THROTTLE = {
  long: {
    limit: throttleLimitFromEnv('THROTTLE_EMAIL_CONFIRM_LIMIT', 20),
    ttl: AUTH_THROTTLE_TTL,
  },
};
const EMAIL_ACTION_THROTTLE = {
  long: {
    limit: throttleLimitFromEnv('THROTTLE_EMAIL_ACTION_LIMIT', 5),
    ttl: AUTH_THROTTLE_TTL,
  },
};
const REGISTER_THROTTLE = {
  long: {
    limit: throttleLimitFromEnv('THROTTLE_REGISTER_LIMIT', 100),
    ttl: AUTH_THROTTLE_TTL,
  },
};
// Session reads are the hottest auth route (SSR validation + client restore
// on every navigation) and a session loop's main amplifier. The limit is
// deliberately multiplex-tolerant: the gateway sees SSR hosts and proxies,
// not browsers, so many users share one peer IP. This bounds extreme storms
// without throttling normal multi-user traffic. Loop elimination lives in
// the clients (coalesced restores, bounded OAuth recovery, SSR negative
// cache); this is the backstop.
const SESSION_THROTTLE = {
  long: {
    limit: throttleLimitFromEnv('THROTTLE_SESSION_LIMIT', 300),
    ttl: AUTH_THROTTLE_TTL,
  },
};

@ApiTags('authentication')
@Controller('authentication')
export class AuthenticationController {
  constructor(
    @Inject(ServiceTokens.AUTHENTICATION_SERVICE)
    private readonly authClient: ClientProxy,
    @Inject(ServiceTokens.PROFILE_SERVICE)
    private readonly profileClient: ClientProxy,
    @Inject(ServiceTokens.STORE_SERVICE)
    private readonly storeClient: ClientProxy,
    private readonly logger: Logger,
    private readonly roleInit: RoleInitService,
    private readonly loginBootstrap: LoginAccountBootstrapService,
    private readonly registerBootstrap: RegisterAccountBootstrapService,
    @Inject(GATEWAY_APP_REGISTRY)
    private readonly appRegistry: AppRegistry
  ) {
    this.authClient
      .connect()
      .then(() => {
        console.log('AuthenticationController connected to authClient');
      })
      .catch((e) => console.error(e));
  }

  @Post('email-action/request')
  @Public()
  @HttpCode(HttpStatus.ACCEPTED)
  @Throttle(EMAIL_ACTION_THROTTLE)
  async requestEmailAction(
    @Headers('x-ot-app-id') appId: string,
    @Body('purpose') purpose: EmailActionPurpose,
    @Body()
    body: { email: string; purpose?: EmailActionPurpose; returnPath?: string }
  ) {
    const app = this.resolveEmailApp(appId);
    const allowedPurposes: EmailActionPurpose[] = [
      'verification',
      'password-reset',
      'magic-link',
    ];
    if (!allowedPurposes.includes(purpose)) {
      throw new HttpException(
        'Invalid email action purpose',
        HttpStatus.BAD_REQUEST
      );
    }
    if (typeof body.email !== 'string' || body.email.trim().length === 0) {
      throw new HttpException('Email is required', HttpStatus.BAD_REQUEST);
    }
    const email = body.email.trim();
    await firstValueFrom(
      this.authClient.send(
        { cmd: AuthCommands.RequestEmailAuthAction },
        {
          email,
          purpose,
          context: {
            appId: app.appId,
            appName: app.name,
            uiBaseUrl: app.uiBaseUrl,
            from: app.authEmail!.from,
            replyTo: app.authEmail!.replyTo,
            returnPath: this.safeReturnPath(body.returnPath),
          },
        }
      )
    );
    return { accepted: true };
  }

  @Post('email-verification/confirm')
  @Public()
  @Throttle(EMAIL_CONFIRM_THROTTLE)
  confirmEmailVerification(@Body() body: { token: string }) {
    return firstValueFrom(
      this.authClient.send(
        { cmd: AuthCommands.ConfirmEmailVerification },
        { token: body.token }
      )
    );
  }

  @Post('guardian-consent/attest')
  @UseGuards(AuthGuard)
  @Throttle(EMAIL_CONFIRM_THROTTLE)
  attestGuardianPermission(
    @Body()
    data: {
      token: string;
      attested: boolean;
      attestationVersion: string;
      dateOfBirth?: string;
    },
    @User() user: UserDetails
  ) {
    return firstValueFrom(
      this.authClient.send(
        { cmd: AuthCommands.AttestGuardianPermission },
        {
          token: data.token,
          attested: data.attested,
          attestationVersion: data.attestationVersion,
          guardianUserId: user.userId,
          ...(data.dateOfBirth ? { dateOfBirth: data.dateOfBirth } : {}),
        }
      )
    ).catch((error) => {
      const response = this.guardianAttestationErrorResponse(error);
      if (response) throw response;
      throw error;
    });
  }

  private guardianAttestationErrorResponse(
    error: unknown
  ): HttpException | null {
    const code = this.authenticationRpcCode(error);
    switch (code) {
      case 'GUARDIAN_TOKEN_INVALID':
      case 'GUARDIAN_ATTESTATION_REQUIRED':
        return new HttpException(
          'The guardian permission link or attestation is invalid.',
          HttpStatus.BAD_REQUEST
        );
      case 'GUARDIAN_ADULT_REQUIRED':
        return new HttpException(
          'An adult account is required to record guardian permission.',
          HttpStatus.FORBIDDEN
        );
      case 'GUARDIAN_TOKEN_USED':
        return new HttpException(
          'This guardian permission link has already been used or expired.',
          HttpStatus.CONFLICT
        );
      default:
        return null;
    }
  }

  private authenticationRpcCode(error: unknown): string | null {
    const expectedCodes = new Set([
      'AGE_CHECK_REQUIRED',
      'AGE_ASSESSMENT_MISMATCH',
      'AGE_UNDER_13',
      'GUARDIAN_EMAIL_REQUIRED',
      'EMAIL_VERIFICATION_REQUIRED',
      'User not found',
      'Invalid password',
      'A valid date of birth is required',
      'GUARDIAN_TOKEN_INVALID',
      'GUARDIAN_ATTESTATION_REQUIRED',
      'GUARDIAN_ADULT_REQUIRED',
      'GUARDIAN_TOKEN_USED',
      'GUARDIAN_PERMISSION_REQUIRED',
      'GUARDIAN_CONTROL_ACCESS_DENIED',
    ]);
    const pending: unknown[] = [error];
    const visited = new Set<object>();

    while (pending.length) {
      const value = pending.shift();
      if (typeof value === 'string' && expectedCodes.has(value)) return value;
      if (!value || typeof value !== 'object' || visited.has(value)) continue;
      visited.add(value);
      const record = value as Record<string, unknown>;
      if (typeof record.code === 'string' && expectedCodes.has(record.code)) {
        return record.code;
      }
      pending.push(record.error, record.message, record.response);
    }

    return null;
  }

  @Post('guardian-consent/withdraw')
  @Public()
  @Throttle(EMAIL_CONFIRM_THROTTLE)
  withdrawGuardianPermissionByToken(@Body() data: { token: string }) {
    return firstValueFrom(
      this.authClient.send(
        { cmd: AuthCommands.WithdrawGuardianPermissionByToken },
        { token: data.token }
      )
    );
  }

  @Post('guardian-consent/withdraw-linked')
  @UseGuards(AuthGuard)
  withdrawLinkedGuardianPermission(
    @Body() data: { dependentUserId: string },
    @User() user: UserDetails
  ) {
    if (
      !user?.userId ||
      !data?.dependentUserId ||
      !['client-interface', 'local-hub'].includes(user.appId)
    ) {
      throw new ForbiddenException('Guardian control is unavailable');
    }
    return firstValueFrom(
      this.authClient.send(
        { cmd: AuthCommands.WithdrawGuardianPermissionForGuardian },
        { guardianUserId: user.userId, dependentUserId: data.dependentUserId }
      )
    ).catch((error) => {
      const code = this.authenticationRpcCode(error);
      if (code === 'GUARDIAN_CONTROL_ACCESS_DENIED') {
        throw new ForbiddenException('Guardian control is unavailable');
      }
      throw error;
    });
  }

  @Post('guardian-consent/resend-continuation')
  @Public()
  @Throttle(EMAIL_CONFIRM_THROTTLE)
  resendGuardianApplicantContinuation(@Body() data: { token: string }) {
    return firstValueFrom(
      this.authClient.send(
        { cmd: AuthCommands.ResendGuardianApplicantContinuation },
        { token: data.token }
      )
    );
  }

  @Post('magic-link/confirm')
  @Public()
  @Throttle(EMAIL_CONFIRM_THROTTLE)
  async confirmMagicLink(
    @Body() body: { token: string },
    @Headers('x-ot-session-mode') sessionMode?: string,
    @Res({ passthrough: true }) response?: Response
  ) {
    return this.withBrowserSession(
      await this.consumeEmailLogin(body.token, 'magic-link'),
      sessionMode,
      response
    );
  }

  @Post('password-reset/confirm')
  @Public()
  @Throttle(PASSWORD_RESET_THROTTLE)
  confirmPasswordReset(
    @Body() body: { token: string; password: string; confirmation: string }
  ) {
    return firstValueFrom(
      this.authClient.send({ cmd: AuthCommands.ConfirmPasswordReset }, body)
    );
  }

  @Post('login')
  @Throttle(LOGIN_THROTTLE)
  @ApiOperation({ summary: 'Login a user' })
  @ApiResponse({ status: 201, description: 'User logged in successfully.' })
  @ApiResponse({ status: 500, description: 'Internal server error.' })
  async loginUser(
    @Body() data: LoginRequest,
    @AppScope() appScope: string,
    @Headers('x-ot-app-id') appId?: string,
    @Headers('origin') origin?: string,
    @Headers('x-ot-session-mode') sessionMode?: string,
    @Res({ passthrough: true }) response?: Response,
    @Req() request?: Request
  ) {
    try {
      this.logger.debug('loginUser called');
      const canonicalAppId = this.resolveRegistrationAppId(
        appId,
        appScope,
        origin,
        request?.headers.host
      );
      if (!canonicalAppId) {
        throw new ForbiddenException('App context is not authorized');
      }
      const ageGateApp =
        canonicalAppId === 'client-interface' || canonicalAppId === 'local-hub';
      const app = ageGateApp ? this.resolveEmailApp(canonicalAppId) : undefined;
      const loginResult = await firstValueFrom(
        this.authClient.send(
          {
            cmd: AuthCommands.Login,
          },
          {
            email: data.email,
            password: data.password,
            mfa: data.mfa,
            appId: canonicalAppId,
            ...(app
              ? {
                  ageAssessment: {
                    dateOfBirth: data.dateOfBirth,
                    guardianEmail: data.guardianEmail,
                    context: {
                      appId: canonicalAppId!,
                      appName: app.name,
                      uiBaseUrl: app.uiBaseUrl,
                      from: app.authEmail!.from,
                      replyTo: app.authEmail!.replyTo,
                    },
                  },
                }
              : {}),
            deferSession: true,
          }
        )
      );
      if (loginResult?.data?.guardianConsentPending) return loginResult;
      const result = await this.withLoginBootstrapTimeout(
        this.loginBootstrap.login(
          data,
          appScope?.trim() ||
            (canonicalAppId
              ? this.profileScopeForApp(canonicalAppId)
              : undefined),
          canonicalAppId || undefined
        )
      );
      return this.withBrowserSession(result, sessionMode, response);
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      const errorCode = this.authenticationRpcCode(error);
      if (errorCode === 'User not found' || errorCode === 'Invalid password') {
        throw new HttpException(
          {
            statusCode: HttpStatus.UNAUTHORIZED,
            code: 'INVALID_CREDENTIALS',
            message: 'Invalid email or password.',
          },
          HttpStatus.UNAUTHORIZED
        );
      }
      // Recoverable login challenges need their JSON body through the public proxy,
      // which serves HTML error pages for 401, 403 and 500.
      const challenge =
        errorCode === 'A valid date of birth is required'
          ? 'AGE_CHECK_REQUIRED'
          : errorCode;
      const instructions = new Map([
        [
          'EMAIL_VERIFICATION_REQUIRED',
          'Verify your email address before signing in.',
        ],
        ['AGE_CHECK_REQUIRED', 'Enter your date of birth to continue.'],
        ['AGE_ASSESSMENT_MISMATCH', 'Check the date of birth you entered.'],
        [
          'GUARDIAN_EMAIL_REQUIRED',
          'Enter a parent or guardian email address.',
        ],
        ['AGE_UNDER_13', 'Sign in is unavailable under age 13.'],
      ]);
      if (challenge && instructions.has(challenge)) {
        throw new HttpException(
          {
            statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
            code: challenge,
            message: instructions.get(challenge),
          },
          HttpStatus.UNPROCESSABLE_ENTITY
        );
      }
      if (errorCode === 'GUARDIAN_PERMISSION_REQUIRED') {
        throw new HttpException(
          {
            statusCode: HttpStatus.FORBIDDEN,
            code: 'GUARDIAN_PERMISSION_REQUIRED',
            message:
              'This account cannot sign in because guardian permission is no longer active.',
          },
          HttpStatus.FORBIDDEN
        );
      }
      this.logger.error('Error in loginUser:', error?.message || error);
      throw new HttpException(
        `Login failed: ${this.errorMessage(error)}`,
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  private async withLoginBootstrapTimeout<T>(
    operation: Promise<T>
  ): Promise<T> {
    const timeoutMarker = Symbol('login-bootstrap-timeout');
    let timeoutHandle: ReturnType<typeof setTimeout> | undefined;

    try {
      return await Promise.race([
        operation,
        new Promise<T>((_, reject) => {
          timeoutHandle = setTimeout(
            () => reject(timeoutMarker),
            LOGIN_BOOTSTRAP_TIMEOUT_MS
          );
        }),
      ]);
    } catch (error) {
      if (error === timeoutMarker) {
        throw new HttpException(
          'Login failed: account bootstrap timed out',
          HttpStatus.SERVICE_UNAVAILABLE
        );
      }
      throw error;
    } finally {
      if (timeoutHandle) {
        clearTimeout(timeoutHandle);
      }
    }
  }

  @Get('session')
  @Throttle(SESSION_THROTTLE)
  @UseGuards(AuthGuard)
  currentSession(@User() user: UserDetails) {
    return {
      data: {
        userId: user.userId,
        email: user.email,
        name: user.name,
        profileId: user.profileId,
        sessionExpiresAt: user.sessionExpiresAt,
      },
    };
  }

  @Post('issue')
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Issue a token for the requested profile' })
  @ApiResponse({ status: 201, description: 'Token issued successfully.' })
  @ApiResponse({ status: 500, description: 'Internal server error.' })
  async issueTokenForProfile(
    @User() user: UserDetails,
    @Body() body: { profileId?: string },
    @AppScope() appScope?: string,
    @Headers('x-ot-session-mode') sessionMode?: string,
    @Res({ passthrough: true }) response?: Response
  ) {
    try {
      const requestedProfileId = body?.profileId?.trim() || user.profileId;
      const currentProfileId = user.profileId;
      const requestedScope = appScope?.trim();
      const isOwnerConsole = requestedScope === 'owner-console';
      const canonicalAppId = requestedScope
        ? this.canonicalAppForScope(requestedScope)
        : null;

      // The user id comes from the authenticated token, never from the request body.
      // Always verify ownership, including when refreshing the current profile.
      const ownedProfiles = await firstValueFrom(
        this.profileClient.send(
          { cmd: ProfileCommands.GetAll },
          { where: { userId: user.userId } }
        )
      );
      const targetProfile = Array.isArray(ownedProfiles)
        ? ownedProfiles.find(
            (profile) =>
              profile.id === requestedProfileId &&
              profile.userId === user.userId
          )
        : undefined;

      if (!targetProfile) {
        throw new ForbiddenException(
          'Profile is not owned by the authenticated user'
        );
      }

      const isSameProfileRefresh = requestedProfileId === currentProfileId;
      if (!canonicalAppId && !isOwnerConsole && !isSameProfileRefresh) {
        throw new ForbiddenException(
          'A registered app scope is required to select another profile'
        );
      }

      if (canonicalAppId || isOwnerConsole) {
        const targetScope = targetProfile.appScope;
        const isGlobalProfile = targetScope === 'global' || targetScope == null;
        const canonicalTargetAppId =
          typeof targetScope === 'string'
            ? this.canonicalAppForScope(targetScope)
            : null;
        const scopeMatches = isOwnerConsole
          ? isGlobalProfile
          : isGlobalProfile || canonicalTargetAppId === canonicalAppId;
        if (!scopeMatches) {
          throw new ForbiddenException(
            'Profile does not belong to the requested app scope'
          );
        }
      }

      return this.withBrowserSession(
        await firstValueFrom(
          this.authClient.send(
            { cmd: AuthCommands.Issue },
            {
              userId: user.userId,
              profileId: requestedProfileId,
              appId: canonicalAppId,
            }
          )
        ),
        sessionMode,
        response
      );
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      this.logger.error(
        'Error in issueTokenForProfile:',
        error?.message || error
      );
      throw new HttpException(
        `Token issue failed: ${this.errorMessage(error)}`,
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  @Post('exchange')
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Exchange current token for a target app token' })
  @ApiResponse({ status: 201, description: 'Token exchanged successfully.' })
  @ApiResponse({ status: 400, description: 'Invalid exchange request.' })
  @ApiResponse({ status: 500, description: 'Internal server error.' })
  async exchangeTokenForApp(
    @User() user: UserDetails,
    @Body() body: { targetAppId?: string }
  ) {
    const targetAppId = body.targetAppId?.trim();
    if (!targetAppId) {
      throw new HttpException(
        'targetAppId is required',
        HttpStatus.BAD_REQUEST
      );
    }

    try {
      await firstValueFrom(
        this.authClient.send(
          { cmd: AuthCommands.CheckGuardianAccess },
          { userId: user.userId, appId: targetAppId }
        )
      );
      const profile = await this.getOrCreateAppScopedProfile(user, targetAppId);
      const issueResult = await firstValueFrom(
        this.authClient.send(
          { cmd: AuthCommands.Issue },
          { userId: user.userId, profileId: profile.id, appId: targetAppId }
        )
      );
      const token =
        issueResult?.data?.newToken ||
        issueResult?.newToken ||
        issueResult?.token;

      if (!token) {
        throw new Error('Authentication service did not return a token');
      }

      return {
        token,
        targetAppId,
        profileId: profile.id,
      };
    } catch (error) {
      this.logger.error(
        'Error in exchangeTokenForApp:',
        error?.message || error
      );
      throw new HttpException(
        `Token exchange failed: ${this.errorMessage(error)}`,
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  @Post('register')
  @ApiOperation({ summary: 'Register a new user' })
  @ApiResponse({ status: 201, description: 'User registered successfully.' })
  @ApiResponse({ status: 500, description: 'Internal server error.' })
  @Throttle(REGISTER_THROTTLE)
  async registerUser(
    @Body() data: RegisterRequest & { guardianEmail?: string },
    @AppScope() appScope: string,
    @Headers('x-ot-app-id') appId?: string,
    @Headers('origin') origin?: string,
    @Req() request?: Request
  ) {
    try {
      this.logger.debug('registerUser called');
      const submittedAge = this.ageAtRegistration(data.dateOfBirth);
      if (submittedAge !== null && submittedAge < 13) {
        throw new ForbiddenException(
          'Registration is unavailable under age 13.'
        );
      }
      if (
        appScope === 'owner-console' &&
        process.env.NODE_ENV === 'production'
      ) {
        throw new ForbiddenException(
          'Owner Console accounts must be provisioned by the deployment bootstrap.'
        );
      }
      const canonicalAppId = this.resolveRegistrationAppId(
        appId,
        appScope,
        origin,
        request?.headers.host
      );
      if (!canonicalAppId) {
        throw new HttpException(
          'Email authentication is not configured for this application',
          HttpStatus.BAD_REQUEST
        );
      }
      const ageGateApp =
        canonicalAppId === 'client-interface' || canonicalAppId === 'local-hub';
      let computedAgeEligibility: 'adult' | undefined;
      if (ageGateApp) {
        if (data.guardianResumeToken) {
          const resume = (await firstValueFrom(
            this.authClient.send(
              { cmd: AuthCommands.ValidateGuardianResume },
              { token: data.guardianResumeToken }
            )
          )) as { valid: true; email: string };
          if (
            resume.email.trim().toLowerCase() !==
            data.email.trim().toLowerCase()
          ) {
            throw new HttpException(
              'The private permission link is for a different applicant.',
              HttpStatus.FORBIDDEN
            );
          }
        } else {
          const age = this.ageAtRegistration(data.dateOfBirth);
          if (age === null) {
            throw new HttpException(
              'A valid date of birth is required to register.',
              HttpStatus.BAD_REQUEST
            );
          }
          if (age < 13)
            throw new ForbiddenException(
              'Registration is unavailable under age 13.'
            );
          if (age < 18) {
            if (!data.guardianEmail || !validator.isEmail(data.guardianEmail)) {
              throw new HttpException(
                'A parent or guardian email is required to request permission.',
                HttpStatus.BAD_REQUEST
              );
            }
            const app = this.resolveEmailApp(canonicalAppId);
            const requested = await firstValueFrom(
              this.authClient.send(
                { cmd: AuthCommands.RequestGuardianPermission },
                {
                  dateOfBirth: data.dateOfBirth,
                  applicantEmail: data.email,
                  guardianEmail: data.guardianEmail,
                  context: {
                    appId: canonicalAppId,
                    appName: app.name,
                    uiBaseUrl: app.uiBaseUrl,
                    from: app.authEmail!.from,
                    replyTo: app.authEmail!.replyTo,
                    returnPath: '/register',
                  },
                }
              )
            );
            return {
              message:
                requested?.sent === false
                  ? 'Guardian permission request is pending, but the email could not be sent.'
                  : 'Guardian permission request sent.',
              data: { guardianConsentPending: true, request: requested },
            };
          }
          computedAgeEligibility = 'adult';
        }
      }
      this.resolveEmailApp(canonicalAppId);

      const {
        dateOfBirth: _privateDateOfBirth,
        ageEligibilityStatus: _untrustedEligibilityStatus,
        ...accountData
      } = data;
      const result = await this.registerBootstrap.register(
        accountData as RegisterRequest,
        appScope,
        computedAgeEligibility
      );
      if (result?.data?.user) {
        // The age-rule expiry date is private account eligibility state, not
        // part of the user DTO returned by the public registration route.
        delete result.data.user.ageEligibilityEndsAt;
      }
      if (!result?.data?.user?.emailVerifiedAt) {
        try {
          await this.requestEmailAction(canonicalAppId, 'verification', {
            email: data.email,
            returnPath: '/',
          });
        } catch (deliveryError) {
          this.logger.error(
            'Registration succeeded but verification delivery failed',
            this.errorMessage(deliveryError)
          );
        }
        return {
          ...result,
          data: {
            ...result.data,
            verificationPending: true,
          },
        };
      }
      return result;
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      this.logger.error(
        'Error in registerUser:',
        error?.message || JSON.stringify(error)
      );
      throw new HttpException(
        `Registration failed: ${this.errorMessage(error)}`,
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  private ageAtRegistration(dateOfBirth?: string): number | null {
    return ageAtRegistration(dateOfBirth);
  }

  @Post('owner-access')
  @UseGuards(AuthGuard)
  @ApiOperation({
    summary: 'Grant owner access for the current user in the active app scope',
  })
  @ApiResponse({ status: 201, description: 'Owner access granted.' })
  @ApiResponse({ status: 500, description: 'Internal server error.' })
  async claimOwnerAccess(
    @User() user: UserDetails,
    @AppScope() appScope: string
  ) {
    if (appScope === 'owner-console' || appScope === 'global') {
      throw new ForbiddenException(
        'Global owner access must be provisioned by an existing platform owner.'
      );
    }

    const effectiveAppScope =
      appScope === 'owner-console' ? 'global' : appScope;

    try {
      const profile = await this.getOrCreateAppScopedProfile(
        user,
        effectiveAppScope
      );

      await this.roleInit.processNow(
        new RoleInitBuilder()
          .setScopeName(effectiveAppScope)
          .setProfile(profile.id)
          .addDefaultProfileOwner(profile.id, effectiveAppScope)
          .addOwnerScopeDefaults()
          .addAssetOwnerPermissions()
          .build()
      );

      return {
        profileId: profile.id,
        appScope: effectiveAppScope,
        ownerAccess: true,
      };
    } catch (error) {
      this.logger.error(
        'Error in claimOwnerAccess:',
        error?.message || JSON.stringify(error)
      );
      throw new HttpException(
        `Owner access failed: ${this.errorMessage(error)}`,
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  @Post('reset')
  @Throttle(PASSWORD_RESET_THROTTLE)
  @ApiOperation({ summary: 'Reset user password' })
  @ApiResponse({ status: 201, description: 'Password reset successfully.' })
  @ApiResponse({ status: 500, description: 'Internal server error.' })
  async resetPassword(@Body() data: ResetPasswordRequest) {
    try {
      return await firstValueFrom(
        this.authClient.send({ cmd: AuthCommands.ResetPassword }, data)
      );
    } catch (error) {
      console.error('Error in resetPassword:', error);
      throw new HttpException(
        `Password reset failed: ${this.errorMessage(error)}`,
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  @Post('enable-mfa')
  @Throttle(MFA_THROTTLE)
  @ApiOperation({ summary: 'Enable multi-factor authentication' })
  @ApiResponse({ status: 201, description: 'MFA enabled successfully.' })
  @ApiResponse({ status: 500, description: 'Internal server error.' })
  async enableMfa(@Body() data: EnableMultiFactorRequest) {
    try {
      return await firstValueFrom(
        this.authClient.send({ cmd: AuthCommands.EnableMultiFactor }, data)
      );
    } catch (error) {
      console.error('Error in enableMfa:', error);
      throw new HttpException(
        `Enable MFA failed: ${this.errorMessage(error)}`,
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  @Post('validate')
  @ApiOperation({ summary: 'Validate authentication token' })
  @ApiResponse({ status: 201, description: 'Token validated successfully.' })
  @ApiResponse({ status: 500, description: 'Internal server error.' })
  async validateToken(
    @Body() data: ValidateTokenRequest,
    @AppScope() appScope?: string,
    @Headers('x-ot-app-id') explicitAppId?: string,
    @Headers('origin') origin?: string,
    @Req() request?: Request
  ) {
    try {
      const appId = this.resolveRegistrationAppId(
        explicitAppId,
        appScope,
        origin,
        request?.headers.host
      );
      return await firstValueFrom(
        this.authClient.send({ cmd: AuthCommands.Validate }, { ...data, appId })
      );
    } catch (error) {
      console.error('Error in validateToken:', error);
      throw new HttpException(
        `Token validation failed: ${this.errorMessage(error)}`,
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  @Post('validate-mfa')
  @Throttle(MFA_THROTTLE)
  @ApiOperation({ summary: 'Validate multi-factor authentication token' })
  @ApiResponse({
    status: 201,
    description: 'MFA token validated successfully.',
  })
  @ApiResponse({ status: 500, description: 'Internal server error.' })
  async validateMfa(@Body() data: { userId: string; token: string }) {
    try {
      return await firstValueFrom(
        this.authClient.send({ cmd: AuthCommands.ValidateTotp }, data)
      );
    } catch (error) {
      console.error('Error in validateMfa:', error);
      throw new HttpException(
        `MFA validation failed: ${this.errorMessage(error)}`,
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  @Post('send-mfa-setup-email')
  @ApiOperation({ summary: 'Send MFA setup confirmation email' })
  @ApiResponse({ status: 201, description: 'MFA setup email sent.' })
  @ApiResponse({ status: 500, description: 'Internal server error.' })
  async sendMfaSetupEmail(@Body() data: { userId: string }) {
    try {
      return await firstValueFrom(
        this.authClient.send({ cmd: AuthCommands.SendMfaSetupEmail }, data)
      );
    } catch (error) {
      this.logger.error('Error in sendMfaSetupEmail:', error?.message || error);
      throw new HttpException(
        `Send MFA setup email failed: ${this.errorMessage(error)}`,
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  @Post('send-mfa-verification-email')
  @ApiOperation({ summary: 'Send MFA verification notification email' })
  @ApiResponse({ status: 201, description: 'MFA verification email sent.' })
  @ApiResponse({ status: 500, description: 'Internal server error.' })
  async sendMfaVerificationEmail(
    @Body() data: { userId: string; action: string }
  ) {
    try {
      return await firstValueFrom(
        this.authClient.send(
          { cmd: AuthCommands.SendMfaVerificationEmail },
          data
        )
      );
    } catch (error) {
      this.logger.error(
        'Error in sendMfaVerificationEmail:',
        error?.message || error
      );
      throw new HttpException(
        `Send MFA verification email failed: ${this.errorMessage(error)}`,
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  @Public()
  @Post('logout')
  @ApiOperation({ summary: 'Logout a user and invalidate token' })
  @ApiResponse({ status: 201, description: 'User logged out successfully.' })
  @ApiResponse({ status: 500, description: 'Internal server error.' })
  async logoutUser(
    @Body() data: { token?: string },
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response
  ) {
    try {
      this.logger.debug('logoutUser called');
      const token = data.token || request.cookies?.ot_session;
      if (!token) {
        response.clearCookie('ot_session', this.browserSessionCookieOptions());
        return { success: true };
      }
      response.clearCookie('ot_session', this.browserSessionCookieOptions());
      const result = await firstValueFrom(
        this.authClient.send({ cmd: AuthCommands.Logout }, { token })
      );
      return result;
    } catch (error) {
      console.error('Error in logoutUser:', error);
      throw new HttpException(
        `Logout failed: ${this.errorMessage(error)}`,
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  private resolveEmailApp(appId: string): AppRegistration {
    const app = this.appRegistry.apps.find((entry) => entry.appId === appId);
    if (!app?.authEmail?.enabled || !app.authEmail.from) {
      throw new HttpException(
        'Email authentication is not configured for this application',
        HttpStatus.BAD_REQUEST
      );
    }
    if (!isApprovedAuthEmailSender(app.authEmail.from)) {
      throw new HttpException(
        'Email authentication sender must use an approved root domain',
        HttpStatus.BAD_REQUEST
      );
    }
    if (
      process.env.NODE_ENV === 'production' &&
      /localhost|127\.0\.0\.1/.test(app.uiBaseUrl)
    ) {
      throw new HttpException(
        'Email authentication callback URL is not production-ready',
        HttpStatus.SERVICE_UNAVAILABLE
      );
    }
    return app;
  }

  private safeReturnPath(path?: string): string {
    return path?.startsWith('/') && !path.startsWith('//') ? path : '/';
  }

  private browserSessionCookieOptions() {
    return sessionCookieOptions();
  }

  private withBrowserSession(
    result: any,
    sessionMode: string | undefined,
    response: Response | undefined
  ) {
    if (sessionMode !== 'cookie' || !response) {
      return result;
    }

    const token = result?.data?.newToken || result?.newToken || result?.token;
    if (typeof token !== 'string' || token.length === 0) {
      throw new HttpException(
        'Authentication response did not include a session token',
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }

    response.cookie('ot_session', token, issuedSessionCookieOptions(token));
    const data = result?.data;
    if (data && typeof data === 'object') {
      const { newToken: _newToken, token: _token, ...safeData } = data;
      return { ...result, data: safeData };
    }
    const { newToken: _newToken, token: _token, ...safeResult } = result;
    return safeResult;
  }

  private async consumeEmailLogin(
    token: string,
    purpose: 'verification' | 'magic-link'
  ) {
    const inspected = (await firstValueFrom(
      this.authClient.send(
        { cmd: AuthCommands.InspectEmailAuthAction },
        { token, purpose }
      )
    )) as { userId: string; email: string; appId: string; returnPath: string };
    this.resolveEmailApp(inspected.appId);
    // Consume before any profile/role side effects. Concurrent redemptions can
    // inspect the same token, but only one may advance to profile creation.
    const consumed = (await firstValueFrom(
      this.authClient.send(
        { cmd: AuthCommands.ConsumeEmailAuthAction },
        { token, purpose, appId: inspected.appId }
      )
    )) as {
      appId: string;
      returnPath: string;
      data: { userId: string; email: string };
    };
    const profileScope = this.profileScopeForApp(consumed.appId);
    const profile = await this.getOrCreateAppScopedProfile(
      {
        userId: consumed.data.userId,
        email: consumed.data.email,
      } as UserDetails,
      profileScope
    );
    const issued = await firstValueFrom(
      this.authClient.send(
        { cmd: AuthCommands.Issue },
        {
          userId: consumed.data.userId,
          profileId: profile.id,
          appId: consumed.appId,
        }
      )
    );
    return {
      ...consumed,
      message: 'Authentication successful',
      data: issued.data,
    };
  }

  private profileScopeForApp(appId: string): string {
    return (
      (
        {
          'opportunity-compass': 'leads-app',
          'fin-commander': 'finance',
          'video-platform': 'video-client',
          d6: 'D6',
        } as Record<string, string>
      )[appId] || appId
    );
  }

  private canonicalAppForScope(appScope: string): string | null {
    const alias = (
      {
        'leads-app': 'opportunity-compass',
        finance: 'fin-commander',
        'video-client': 'video-platform',
        D6: 'd6',
      } as Record<string, string>
    )[appScope];
    const appId = alias || appScope;
    return this.appRegistry.apps.some((app) => app.appId === appId)
      ? appId
      : null;
  }

  private resolveRegistrationAppId(
    appId?: string,
    appScope?: string,
    origin?: string,
    requestHost?: string
  ): string | null {
    // The HTTP headers are caller-controlled labels. Bind auth policy to the
    // registered browser origin, then reject labels that disagree with it.
    if (!origin) return null;
    try {
      const originUrl = new URL(origin).origin;
      const originAppId =
        this.appRegistry.apps.find((app) => {
          try {
            return new URL(app.uiBaseUrl).origin === originUrl;
          } catch {
            return false;
          }
        })?.appId || null;
      if (!originAppId) return null;
      if (requestHost) {
        let host: string;
        try {
          const requestUrl = new URL(
            `${new URL(origin).protocol}//${requestHost.trim()}`
          );
          const defaultPort = requestUrl.protocol === 'https:' ? '443' : '80';
          host = `${requestUrl.hostname.toLowerCase().replace(/\.$/, '')}:${
            requestUrl.port || defaultPort
          }`;
        } catch {
          return null;
        }
        const authority = (baseUrl: string): string | null => {
          try {
            const url = new URL(baseUrl);
            const defaultPort = url.protocol === 'https:' ? '443' : '80';
            return `${url.hostname.toLowerCase().replace(/\.$/, '')}:${
              url.port || defaultPort
            }`;
          } catch {
            return null;
          }
        };
        const uiHostApps = this.appRegistry.apps.filter(
          (app) => authority(app.uiBaseUrl) === host
        );
        const apiHostApps = this.appRegistry.apps.filter(
          (app) => authority(app.apiBaseUrl) === host
        );
        const hostApps = uiHostApps.length === 1 ? uiHostApps : apiHostApps;
        if (!hostApps.some((app) => app.appId === originAppId)) return null;
      }
      const explicitAppId = appId?.trim();
      const scopedAppId = appScope?.trim();
      if (
        explicitAppId &&
        this.canonicalAppForScope(explicitAppId) !== originAppId
      )
        return null;
      if (scopedAppId && this.canonicalAppForScope(scopedAppId) !== originAppId)
        return null;
      return originAppId;
    } catch {
      return null;
    }
  }

  private errorMessage(error: unknown): string {
    if (typeof error === 'string') {
      return error;
    }
    if (error && typeof error === 'object' && 'message' in error) {
      return String((error as { message: unknown }).message);
    }
    return 'Unknown authentication error';
  }

  private async getOrCreateAppScopedProfile(
    user: UserDetails,
    targetAppId: string
  ): Promise<ProfileDto> {
    const effectiveAppScope =
      targetAppId === 'owner-console'
        ? 'global'
        : this.profileScopeForApp(targetAppId);
    const profiles = (await firstValueFrom(
      this.profileClient.send(
        { cmd: ProfileCommands.GetAll },
        { where: { userId: user.userId } }
      )
    )) as ProfileDto[];
    const appScopedProfile = profiles.find(
      (profile) => profile.appScope === effectiveAppScope
    );
    if (appScopedProfile) {
      return appScopedProfile;
    }

    const globalProfile = profiles.find(
      (profile) => !profile.appScope || profile.appScope === 'global'
    );
    const seedProfile = globalProfile || profiles[0] || null;
    if (!seedProfile) {
      throw new Error('No profile available for user');
    }

    const newProfile: CreateProfileDto & {
      appScope: string;
      copyPermissionsFromGlobalProfile?: boolean;
    } = {
      userId: seedProfile.userId,
      name: seedProfile.profileName || user.email,
      description: '',
      profilePic: seedProfile.avatarUrl || '',
      coverPic: '',
      bio: seedProfile.bio || '',
      location: '',
      occupation: '',
      interests: '',
      skills: '',
      appScope: effectiveAppScope,
      copyPermissionsFromGlobalProfile: false,
    };

    const createdProfile = (await firstValueFrom(
      this.profileClient.send({ cmd: ProfileCommands.Create }, newProfile)
    )) as ProfileDto;
    const roleInitOptions = new RoleInitBuilder()
      .setScopeName(effectiveAppScope)
      .setProfile(createdProfile.id)
      .addDefaultProfileOwner(createdProfile.id, effectiveAppScope)
      .addAppScopeDefaults()
      .addAssetOwnerPermissions()
      .build();

    await this.roleInit.processNow(roleInitOptions);
    return createdProfile;
  }
}
