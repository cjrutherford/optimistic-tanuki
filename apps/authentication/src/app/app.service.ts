import { isRollingSessionApp } from '@optimistic-tanuki/models';
import { assertRollingSession } from '../tokens/session-activity';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { getRepositoryToken, InjectRepository } from '@nestjs/typeorm';
import { JwtService } from '@nestjs/jwt';
import { UserEntity } from '../user/entities/user.entity';
import { In, Repository } from 'typeorm';
import validator from 'validator';
import {
  MfaService,
  PasswordPolicyService,
  TokenIssuerService,
} from '@optimistic-tanuki/auth-domain';
import { SaltedHashService } from '@optimistic-tanuki/encryption';
import {
  EmailService,
  renderDomainEmailTemplate,
} from '@optimistic-tanuki/email';
import { RpcException } from '@nestjs/microservices';
import * as qrcode from 'qrcode';
import { TokenEntity } from '../tokens/entities/token.entity';
import { KeyService } from './key.service';
import { KeyDatum } from '../key-data/entities/key-datum.entity';
import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'crypto';
import { authenticator } from 'otplib';
import { GuardianPermissionService } from '../guardian-permissions/guardian-permission.service';
import { ProfileOwnershipVerifier } from './profile-ownership-verifier.service';
import { AccountDeletionFenceService } from '../account-deletion/account-deletion-fence.service';

@Injectable()
export class AppService {
  constructor(
    private readonly l: Logger,
    private readonly configService: ConfigService,
    @Inject(getRepositoryToken(UserEntity))
    private readonly userRepo: Repository<UserEntity>,
    @Inject(getRepositoryToken(TokenEntity))
    private readonly tokenRepo: Repository<TokenEntity>,
    @Inject(getRepositoryToken(KeyDatum))
    private readonly keyRepo: Repository<KeyDatum>,
    private readonly saltedHashService: SaltedHashService,
    private readonly passwordPolicyService: PasswordPolicyService,
    private readonly mfaService: MfaService,
    private readonly tokenIssuerService: TokenIssuerService,
    private readonly keyService: KeyService,
    @Inject('JWT_SECRET') private readonly jwtSecret: string,
    @Inject('totp') private readonly totp: typeof authenticator,
    private readonly jsonWebToken: JwtService,
    private readonly emailService: EmailService,
    private readonly guardianPermissionService: GuardianPermissionService,
    private readonly profileOwnershipVerifier: ProfileOwnershipVerifier,
    private readonly accountDeletionFence: AccountDeletionFenceService
  ) {}

  private normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  async getAllUsersForNotifications(): Promise<
    Array<{ id: string; email: string }>
  > {
    const users = await this.userRepo.find({ select: ['id', 'email'] });
    return users.map(({ id, email }) => ({ id, email }));
  }

  async getUsersByIdsForNotifications(
    userIds: string[]
  ): Promise<Array<{ id: string; email: string }>> {
    const ids = [...new Set(userIds)].filter(Boolean).slice(0, 100);
    if (!ids.length) return [];
    const users = await this.userRepo.find({
      where: { id: In(ids) },
      select: ['id', 'email'],
    });
    return users.map(({ id, email }) => ({ id, email }));
  }

  private autoVerifyEmailsEnabled(): boolean {
    return (
      String(
        this.configService.get<string | boolean>('AUTH_AUTO_VERIFY_EMAILS') ??
          'false'
      ).toLowerCase() === 'true'
    );
  }

  private maxFailedLogins(): number {
    const raw = Number(this.configService.get('AUTH_MAX_FAILED_LOGINS'));
    return Number.isFinite(raw) && raw > 0 ? raw : 5;
  }

  private lockoutDurationMs(): number {
    const raw = Number(this.configService.get('AUTH_LOCKOUT_MINUTES'));
    const minutes = Number.isFinite(raw) && raw > 0 ? raw : 15;
    return minutes * 60_000;
  }

  private assertNotLocked(user: UserEntity): void {
    if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      const minutes = Math.ceil(
        (user.lockedUntil.getTime() - Date.now()) / 60_000
      );
      this.l.warn(`Login blocked for locked account: userId=${user.id}`);
      throw new RpcException(
        `ACCOUNT_LOCKED: Too many failed login attempts. Try again in ${minutes} minute(s).`
      );
    }
  }

  private async registerFailedLogin(user: UserEntity): Promise<void> {
    const maxAttempts = this.maxFailedLogins();
    const nextCount = (user.failedLoginCount ?? 0) + 1;
    const patch: Partial<UserEntity> = { failedLoginCount: nextCount };
    if (nextCount >= maxAttempts) {
      patch.failedLoginCount = 0;
      patch.lockedUntil = new Date(Date.now() + this.lockoutDurationMs());
      this.l.warn(
        `Account locked after ${nextCount} failed login attempts: userId=${user.id}`
      );
    }
    await this.userRepo.update(user.id, patch);
  }

  private async clearFailedLogins(user: UserEntity): Promise<void> {
    if ((user.failedLoginCount ?? 0) > 0 || user.lockedUntil) {
      await this.userRepo.update(user.id, {
        failedLoginCount: 0,
        lockedUntil: null,
      });
    }
  }

  async getUserIdFromEmail(email: string): Promise<string> {
    try {
      const normalizedEmail = this.normalizeEmail(email);
      const user = await this.userRepo.findOne({
        where: { email: normalizedEmail },
      });
      if (!user) {
        throw new RpcException('User not found');
      }
      await this.accountDeletionFence.assertActiveAccount(user.id);

      this.l.debug(`Found user ID ${user.id} for email ${normalizedEmail}`);
      return user.id;
    } catch (e) {
      if (e instanceof RpcException) {
        throw e;
      }
      throw new RpcException(e);
    }
  }

  async bootstrapOwner(
    email: string,
    fn: string,
    ln: string,
    password: string,
    bio = 'Platform owner'
  ): Promise<{ created: boolean; user: UserEntity }> {
    const normalizedEmail = this.normalizeEmail(email);
    const existingUser = await this.userRepo.findOne({
      where: { email: normalizedEmail },
    });

    if (existingUser) {
      await this.accountDeletionFence.assertActiveAccount(existingUser.id);
      await this.userRepo.update(existingUser.id, {
        firstName: fn,
        lastName: ln,
        bio,
        emailVerifiedAt: existingUser.emailVerifiedAt || new Date(),
      });
      return { created: false, user: existingUser };
    }

    const result = await this.registerUser(
      normalizedEmail,
      fn,
      ln,
      password,
      password,
      bio
    );
    const user = result.data.user as UserEntity;
    await this.userRepo.update(user.id, { emailVerifiedAt: new Date() });
    return { created: true, user };
  }

  async login(
    email: string,
    password: string,
    mfa?: string,
    profileId?: string,
    appId?: string,
    ageAssessment?: {
      dateOfBirth?: string;
      guardianEmail?: string;
      context: import('../guardian-permissions/guardian-permission.service').GuardianPermissionContext;
    },
    deferSession = false
  ) {
    try {
      const normalizedEmail = this.normalizeEmail(email);
      const user = await this.userRepo.findOne({
        where: { email: normalizedEmail },
        relations: ['keyData'],
      });
      if (!user) {
        throw new RpcException('User not found');
      }
      await this.accountDeletionFence.assertActiveAccount(user.id);

      // Per-account brute-force protection: reject while the account is locked.
      this.assertNotLocked(user);

      const { id: userId, password: storedHash, totpSecret } = user;

      const valid = await this.saltedHashService.validateHash(
        password,
        storedHash,
        user.keyData?.salt
      );

      if (!valid) {
        await this.registerFailedLogin(user);
        throw new RpcException('Invalid password');
      }

      try {
        this.mfaService.assertLoginToken(totpSecret, mfa);
      } catch (e) {
        await this.registerFailedLogin(user);
        throw new RpcException((e as Error).message);
      }

      // Only disclose verification state after the credentials have been proved.
      if (!user.emailVerifiedAt && this.autoVerifyEmailsEnabled()) {
        user.emailVerifiedAt = new Date();
        await this.userRepo.save(user);
      }

      if (!user.emailVerifiedAt) {
        throw new RpcException('EMAIL_VERIFICATION_REQUIRED');
      }

      // Successful authentication clears any accumulated failed attempts.
      await this.clearFailedLogins(user);
      if (ageAssessment) {
        const assessment =
          await this.guardianPermissionService.assessUnassessedLogin({
            userId: user.id,
            email: normalizedEmail,
            status: user.ageEligibilityStatus || 'legacy',
            ageEligibilityEndsAt: user.ageEligibilityEndsAt,
            dateOfBirth: ageAssessment.dateOfBirth,
            guardianEmail: ageAssessment.guardianEmail,
            context: ageAssessment.context,
          });
        if (assessment.pending) {
          return {
            message: assessment.sent
              ? 'Guardian permission request sent.'
              : 'Guardian permission email could not be sent. Please retry.',
            data: {
              guardianConsentPending: true,
              guardianEmailSent: assessment.sent,
            },
          };
        }
      }
      await this.guardianPermissionService.assertAccountAccess(user.id, appId);

      if (deferSession) {
        return {
          message: 'Eligibility checked',
          code: 0,
          data: { eligibilityChecked: true },
        };
      }

      const selectedProfileId =
        await this.profileOwnershipVerifier.resolveSelection(userId, profileId);

      const tk = this.tokenIssuerService.issueForUser(
        {
          userId,
          firstName: user.firstName,
          lastName: user.lastName,
          email: normalizedEmail,
        },
        selectedProfileId,
        appId
      );

      delete user.keyData;
      delete user.password;
      const ntk = {
        tokenData: tk,
        userId,
        user,
        revoked: false,
        profileId: selectedProfileId || null,
      };
      await this.tokenRepo.save(ntk);

      return { message: 'Login successful', code: 0, data: { newToken: tk } };
    } catch (e) {
      console.error('Error in login:', e);
      if (e instanceof RpcException) {
        throw e;
      }
      throw new RpcException(e.message);
    }
  }

  /**
   * First step of the hosted OAuth sign-in (`/api/oauth/login`). Applies the
   * same gates as `login` (deletion fence, lockout, verified email, password,
   * guardian access) without issuing an OT session. When the account has MFA
   * the caller must follow up with `oauthMfaStep`.
   */
  async oauthPasswordStep(
    email: string,
    password: string
  ): Promise<{ userId: string; mfaRequired: boolean }> {
    const user = await this.userRepo.findOne({
      where: { email: this.normalizeEmail(email) },
      relations: ['keyData'],
    });
    if (!user || !user.password) throw new RpcException('Invalid credentials');
    await this.accountDeletionFence.assertActiveAccount(user.id);
    this.assertNotLocked(user);
    if (!user.emailVerifiedAt && this.autoVerifyEmailsEnabled()) {
      user.emailVerifiedAt = new Date();
      await this.userRepo.save(user);
    }
    if (!user.emailVerifiedAt) {
      throw new RpcException('EMAIL_VERIFICATION_REQUIRED');
    }
    const valid = await this.saltedHashService.validateHash(
      password,
      user.password,
      user.keyData?.salt
    );
    if (!valid) {
      await this.registerFailedLogin(user);
      throw new RpcException('Invalid credentials');
    }
    await this.guardianPermissionService.assertAccountAccess(user.id);
    if (!user.totpSecret) await this.clearFailedLogins(user);
    return { userId: user.id, mfaRequired: !!user.totpSecret };
  }

  /** Second step of the hosted OAuth sign-in: the TOTP code, with lockout accounting. */
  async oauthMfaStep(
    userId: string,
    token: string
  ): Promise<{ userId: string }> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new RpcException('Invalid credentials');
    await this.accountDeletionFence.assertActiveAccount(user.id);
    this.assertNotLocked(user);
    try {
      this.mfaService.assertLoginToken(user.totpSecret, token ?? '');
    } catch {
      await this.registerFailedLogin(user);
      throw new RpcException('Invalid MFA token');
    }
    await this.clearFailedLogins(user);
    return { userId: user.id };
  }

  async registerUser(
    email: string,
    fn: string,
    ln: string,
    password: string,
    confirm: string,
    bio = '',
    ageEligibilityStatus: 'adult' | 'minor' | undefined = undefined
  ) {
    try {
      const normalizedEmail = this.normalizeEmail(email);
      if (typeof password !== 'string' || typeof confirm !== 'string') {
        throw new RpcException('Invalid data');
      }
      this.l.log('Registering user:', normalizedEmail, fn, ln, bio);
      try {
        this.passwordPolicyService.ensurePasswordConfirmation(
          password,
          confirm
        );
      } catch (e) {
        throw new RpcException((e as Error).message);
      }
      this.l.log('Passwords match, proceeding with registration');
      if (
        typeof normalizedEmail !== 'string' ||
        !validator.isEmail(normalizedEmail)
      ) {
        this.l.error(`Invalid Email: ${normalizedEmail}`);
        throw new RpcException('Invalid Email ' + normalizedEmail);
      }
      if (!fn) {
        this.l.error('First name is required');
        throw new RpcException('First Name is required');
      }
      if (!ln) {
        this.l.error('Last name is required');
        throw new RpcException('Last Name is required');
      }
      this.l.log('Email is valid, checking for existing user');
      const existingUser = await this.userRepo.findOne({
        where: { email: normalizedEmail },
      });
      this.l.log(
        existingUser
          ? `Existing user found for bootstrap reconciliation: id=${existingUser.id}`
          : 'No existing bootstrap user found'
      );
      if (existingUser) {
        console.error('User already exists');
        throw new RpcException('User already exists');
      }
      this.l.log('Creating new user hash');
      const hashData = await this.saltedHashService.createNewHash(password);
      if (!hashData) {
        console.error('Error creating hash');
        throw new RpcException('Error creating hash');
      }
      this.l.log('Password hash created successfully');
      const insertResult = await this.userRepo.insert({
        email: normalizedEmail,
        firstName: fn,
        lastName: ln,
        password: hashData.hash,
        keyData: { salt: hashData.salt },
        bio: bio,
        emailVerifiedAt: this.autoVerifyEmailsEnabled() ? new Date() : null,
        ...(ageEligibilityStatus ? { ageEligibilityStatus } : {}),
      });
      this.l.log('User inserted successfully:', insertResult);
      const newUserId = insertResult.identifiers[0].id;
      const newUser = await this.userRepo.findOne({ where: { id: newUserId } }); // njsscan-ignore: node_nosqli_injection

      if (!newUser) {
        console.error('Error retrieving new user after insert');
        throw new RpcException('Error retrieving new user');
      }
      const { pubKey, privLocation } = await this.keyService.generateUserKeys(
        newUser.id,
        hashData.hash
      );
      this.l.log('User keys generated successfully:', pubKey, privLocation);
      const nk: Partial<KeyDatum> = {
        public: Buffer.from(pubKey),
        salt: hashData.salt.toString(),
      };

      this.l.log(`Saving new key data for user: ${newUser.id}`);
      const newKeyData = await this.keyRepo.save({ ...nk });
      newUser.keyData = newKeyData;
      await this.userRepo.save(newUser);

      this.l.log(`New user registered successfully: ${newUser.id}`);
      return {
        message: 'User Created',
        code: 0,
        data: {
          pub: pubKey,
          user: newUser,
          privKey: privLocation,
          inventory: undefined,
        },
      };
    } catch (e) {
      console.trace(e);
      console.error('Error in registerUser:', e);
      throw new RpcException(e);
    }
  }

  async resetPassword(
    email: string,
    newPassword: string,
    confirm: string,
    oldPass: string,
    mfa?: string
  ) {
    // Implement your password reset logic here
    try {
      this.passwordPolicyService.ensurePasswordConfirmation(
        newPassword,
        confirm
      );
    } catch (e) {
      throw new RpcException((e as Error).message);
    }

    const normalizedEmail = this.normalizeEmail(email);
    const user = await this.userRepo.findOne({
      where: { email: normalizedEmail },
      relations: ['keyData'],
    });
    if (!user || !user.keyData) {
      throw new RpcException('User not found');
    }
    await this.accountDeletionFence.assertActiveAccount(user.id);

    const valid = await this.saltedHashService.validateHash(
      oldPass,
      user.password,
      user.keyData.salt
    );

    if (!valid) {
      throw new RpcException('Invalid old password');
    }

    try {
      this.mfaService.assertLoginToken(user.totpSecret, mfa);
    } catch (e) {
      throw new RpcException((e as Error).message);
    }

    const { salt, hash } = this.saltedHashService.createNewHash(newPassword);
    user.password = hash;
    user.keyData.salt = salt;
    await this.userRepo.save(user);
    return { message: 'Password reset successful', code: 0 };
  }

  private oauthCallbackIdentity(data: {
    userId: string;
    profileId: string;
    appId: string;
  }) {
    const uuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (
      !data ||
      typeof data.userId !== 'string' ||
      !uuid.test(data.userId) ||
      typeof data.profileId !== 'string' ||
      !uuid.test(data.profileId) ||
      typeof data.appId !== 'string' ||
      !/^[a-z][a-z0-9_-]{0,127}$/.test(data.appId)
    )
      throw new RpcException('Invalid OAuth callback identity');
    return {
      userId: data.userId.toLowerCase(),
      profileId: data.profileId.toLowerCase(),
      appId: data.appId,
    };
  }

  /** Internal RPC only. Transient Gateway stores receive a reference, never a bearer. */
  async createOAuthCallbackSession(data: {
    userId: string;
    profileId: string;
    appId: string;
  }) {
    const identity = this.oauthCallbackIdentity(data);
    await this.accountDeletionFence.assertActiveAccount(identity.userId);
    const issued = await this.issueToken(
      identity.userId,
      identity.profileId,
      identity.appId
    );
    const row = await this.tokenRepo.findOne({
      where: { tokenData: issued.data.newToken, revoked: false },
    });
    if (
      !row ||
      row.userId !== identity.userId ||
      row.profileId !== identity.profileId
    )
      throw new RpcException('OAuth callback session unavailable');
    return { sessionId: row.id, ...identity };
  }

  /** Resolve only after the Gateway has consumed its origin/nonce-bound one-time grant. */
  async resolveOAuthCallbackSession(data: {
    sessionId: string;
    userId: string;
    profileId: string;
    appId: string;
  }) {
    const identity = this.oauthCallbackIdentity(data);
    await this.accountDeletionFence.assertActiveAccount(identity.userId);
    if (
      typeof data.sessionId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        data.sessionId
      )
    )
      throw new RpcException('Invalid OAuth callback session');
    const row = await this.tokenRepo.findOne({
      where: {
        id: data.sessionId.toLowerCase(),
        userId: identity.userId,
        profileId: identity.profileId,
        revoked: false,
      },
    });
    if (!row || row.revoked)
      throw new RpcException('OAuth callback session unavailable');
    const validation = await this.validateToken(row.tokenData, identity.appId);
    const claims = validation.data as {
      userId?: string;
      profileId?: string;
      appId?: string;
    };
    if (
      !validation.isValid ||
      claims.userId?.toLowerCase() !== identity.userId ||
      claims.profileId?.toLowerCase() !== identity.profileId ||
      claims.appId !== identity.appId
    )
      throw new RpcException('OAuth callback session binding mismatch');
    await this.profileOwnershipVerifier.resolveSelection(
      identity.userId,
      identity.profileId
    );
    return { token: row.tokenData };
  }

  async validateToken(token: string, appId?: string, activity = false) {
    try {
      let valid: {
        userId?: string;
        appId?: string;
        profileId?: string;
        iat?: number;
      };
      try {
        valid = await this.jsonWebToken.verifyAsync(token, {
          secret: this.jwtSecret,
        });
      } catch (error) {
        if ((error as Error)?.name !== 'TokenExpiredError') throw error;
        valid = await this.jsonWebToken.verifyAsync(token, {
          secret: this.jwtSecret,
          ignoreExpiration: true,
        });
        if (!isRollingSessionApp(valid.appId)) throw error;
      }
      if (!valid) {
        throw new RpcException('Invalid token');
      }
      const storedToken = await this.tokenRepo.findOne({
        where: { tokenData: token },
      });
      if (!storedToken || storedToken.revoked) {
        throw new RpcException('Token is invalid or revoked');
      }
      const userId = String((valid as { userId?: string }).userId || '');
      if (!userId) throw new RpcException('Token user was not found');
      await this.accountDeletionFence.assertActiveAccount(userId);
      const tokenAppId = (valid as { appId?: string }).appId;
      if (tokenAppId && appId && tokenAppId !== appId) {
        throw new RpcException(
          'Token application scope does not match request'
        );
      }
      const user = userId
        ? await this.userRepo.findOne({ where: { id: userId } })
        : null;
      if (!user) {
        throw new RpcException('Token user was not found');
      }
      await this.guardianPermissionService.assertAccountAccess(
        user.id,
        tokenAppId || appId
      );
      const sessionExpiresAt = isRollingSessionApp(tokenAppId)
        ? await assertRollingSession(
            this.tokenRepo,
            storedToken.id,
            valid,
            activity === true
          )
        : undefined;
      return {
        ...(sessionExpiresAt ? { sessionExpiresAt } : {}),
        message: 'Token is valid',
        code: 0,
        data: valid,
        isValid: true,
        emailVerified: Boolean(user.emailVerifiedAt),
      };
    } catch (e) {
      throw new RpcException('Invalid token');
    }
  }

  async setupTotp(userId: string) {
    // Implement your TOTP setup logic here
    const newSecret = randomBytes(20).toString('hex');
    try {
      const existingUser = await this.userRepo.findOne({
        where: { id: userId },
      });
      if (!existingUser) throw new RpcException('User not found');
      await this.accountDeletionFence.assertActiveAccount(existingUser.id);
      if (existingUser.totpSecret)
        throw new RpcException('TOTP already set up');
      await this.userRepo.update(userId, { totpSecret: newSecret });

      // Send MFA setup confirmation email
      const template = this.renderSecurityEmail(
        'Multi-Factor Authentication Enabled',
        [
          `Hello ${existingUser.firstName || ''},`,
          'Multi-factor authentication has been enabled on your account. Please scan the QR code with your authenticator app to complete setup.',
        ],
        'If you did not initiate this, please contact support immediately.'
      );
      await this.emailService.sendEmail({
        to: existingUser.email,
        subject: 'Multi-Factor Authentication Enabled',
        text: template.text,
        html: template.html,
      });

      return {
        message: 'TOTP setup successful',
        code: 0,
        data: {
          qr: qrcode.toDataURL(
            authenticator.keyuri(userId, 'optomistic-tanuki', newSecret)
          ),
        },
      };
    } catch (e) {
      console.error('Error setting up TOTP:', e);
      throw new RpcException(`TOTP setup failed: ${e.message}`);
    }
  }

  async validateTotp(userId: string, token: string) {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user || !user.totpSecret) {
      throw new RpcException('User not found or TOTP not set up');
    }
    await this.accountDeletionFence.assertActiveAccount(user.id);
    try {
      this.mfaService.validateToken(user.totpSecret, token);
    } catch (e) {
      throw new RpcException((e as Error).message);
    }
    return { message: 'TOTP token is valid', code: 0 };
  }

  async sendMfaSetupEmail(userId: string) {
    try {
      const user = await this.userRepo.findOne({ where: { id: userId } });
      if (!user) throw new RpcException('User not found');
      await this.accountDeletionFence.assertActiveAccount(user.id);

      const template = this.renderSecurityEmail(
        'Multi-Factor Authentication Setup',
        [
          `Hello ${user.firstName || ''},`,
          'A request to enable multi-factor authentication on your account has been initiated. Please use your authenticator app to complete setup.',
        ],
        'If you did not request this, please secure your account immediately.'
      );

      const result = await this.emailService.sendEmail({
        to: user.email,
        subject: 'Multi-Factor Authentication Setup',
        text: template.text,
        html: template.html,
      });

      return {
        message: 'MFA setup email sent',
        code: 0,
        data: { sent: result.success },
      };
    } catch (e) {
      if (e instanceof RpcException) throw e;
      throw new RpcException(e.message || e);
    }
  }

  async sendMfaVerificationEmail(userId: string, action: string) {
    try {
      const user = await this.userRepo.findOne({ where: { id: userId } });
      if (!user) throw new RpcException('User not found');
      await this.accountDeletionFence.assertActiveAccount(user.id);

      const template = this.renderSecurityEmail(
        'Security Alert: MFA Verification',
        [
          `Hello ${user.firstName || ''},`,
          `A multi-factor authentication verification was performed on your account for: ${action}.`,
        ],
        'If this was not you, please change your password immediately.'
      );

      const result = await this.emailService.sendEmail({
        to: user.email,
        subject: 'Security Alert: MFA Verification',
        text: template.text,
        html: template.html,
      });

      return {
        message: 'MFA verification email sent',
        code: 0,
        data: { sent: result.success },
      };
    } catch (e) {
      if (e instanceof RpcException) throw e;
      throw new RpcException(e.message || e);
    }
  }

  /**
   * Proves control of an existing local account by password, by user id. Used
   * by the OAuth link step. Shares the login lockout counters and MFA check so
   * it cannot be used to guess passwords faster than sign-in allows.
   */
  async verifyUserPassword(userId: string, password: string, mfa?: string) {
    const user = await this.userRepo.findOne({
      where: { id: userId },
      relations: ['keyData'],
    });
    if (!user) throw new RpcException('User not found');
    await this.accountDeletionFence.assertActiveAccount(user.id);
    this.assertNotLocked(user);
    if (!user.password) {
      return {
        message: 'Account has no password',
        code: 0,
        data: { valid: false },
      };
    }
    const valid = await this.saltedHashService.validateHash(
      password,
      user.password,
      user.keyData?.salt
    );
    if (!valid) {
      await this.registerFailedLogin(user);
      return { message: 'Invalid password', code: 0, data: { valid: false } };
    }
    try {
      this.mfaService.assertLoginToken(user.totpSecret, mfa);
    } catch {
      await this.registerFailedLogin(user);
      return { message: 'Invalid MFA token', code: 0, data: { valid: false } };
    }
    await this.clearFailedLogins(user);
    return { message: 'Password verified', code: 0, data: { valid: true } };
  }

  private oauthLinkCodeHash(userId: string, code: string): string {
    return createHmac('sha256', this.jwtSecret)
      .update(`oauth-link-code:${userId}:${code}`)
      .digest('hex');
  }

  /**
   * Emails a 6-digit link code to the account address. Nothing is persisted
   * here: the caller (gateway) keeps the returned HMAC with its own expiry and
   * single-use bookkeeping, so the plaintext code exists only in the email.
   */
  async sendOAuthLinkCode(userId: string, appName?: string) {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new RpcException('User not found');
    await this.accountDeletionFence.assertActiveAccount(user.id);
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const label = appName?.trim() || 'Optimistic Tanuki';
    const template = this.renderSecurityEmail(
      'Confirm linking a sign-in provider',
      [
        `Hello ${user.firstName || ''},`,
        `Use this code to link a sign-in provider to your ${label} account: ${code}`,
        'The code expires in 10 minutes.',
      ],
      'If you did not request this, you can ignore this email. No provider is linked without the code.'
    );
    const result = await this.emailService.sendEmail({
      to: user.email,
      subject: `Your ${label} link code`,
      text: template.text,
      html: template.html,
    });
    return {
      message: 'OAuth link code issued',
      code: 0,
      data: {
        sent: result.success === true,
        codeHash: this.oauthLinkCodeHash(user.id, code),
      },
    };
  }

  async verifyOAuthLinkCode(userId: string, code: string, codeHash: string) {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new RpcException('User not found');
    await this.accountDeletionFence.assertActiveAccount(user.id);
    const expected = Buffer.from(this.oauthLinkCodeHash(user.id, String(code)));
    const supplied = Buffer.from(String(codeHash));
    const valid =
      /^\d{6}$/.test(String(code)) &&
      expected.length === supplied.length &&
      timingSafeEqual(expected, supplied);
    return {
      message: valid ? 'OAuth link code valid' : 'OAuth link code invalid',
      code: 0,
      data: { valid },
    };
  }

  private renderSecurityEmail(heading: string, body: string[], note: string) {
    return renderDomainEmailTemplate({
      domain:
        this.configService.get<string>('SMTP_FROM') || 'optimistic-tanuki.com',
      appName: 'Optimistic Tanuki',
      heading,
      body,
      note,
      tone: 'security',
    });
  }

  async issueToken(userId: string, profileId?: string, appId?: string) {
    try {
      this.l.debug(
        `Issuing token for userId: ${userId}, profileId: ${profileId}`
      );
      const user = await this.userRepo.findOne({
        where: { id: userId },
        relations: ['keyData'],
      });
      if (!user) throw new RpcException('User not found');
      await this.accountDeletionFence.assertActiveAccount(user.id);
      if (!user.emailVerifiedAt) {
        throw new RpcException('EMAIL_VERIFICATION_REQUIRED');
      }
      await this.guardianPermissionService.assertAccountAccess(user.id, appId);

      const selectedProfileId =
        await this.profileOwnershipVerifier.resolveSelection(
          user.id,
          profileId
        );

      const tk = this.tokenIssuerService.issueForUser(
        {
          userId: user.id,
          firstName: user.firstName,
          lastName: user.lastName,
          email: user.email,
        },
        selectedProfileId,
        appId
      );

      // Save token
      const ntk = {
        tokenData: tk,
        userId: user.id,
        user,
        revoked: false,
        profileId: selectedProfileId || null,
      };
      await this.tokenRepo.save(ntk);

      // remove sensitive fields before returning user
      delete user.keyData;
      delete user.password;

      return { message: 'Issued token', code: 0, data: { newToken: tk } };
    } catch (e) {
      this.l.error('Error issuing token', e instanceof Error ? e.message : e);
      if (e instanceof RpcException) throw e;
      throw new RpcException(e.message || e);
    }
  }

  /**
   * Returns sanitized public OAuth provider config (no secrets).
   * If a domain is provided and per-domain overrides exist in config,
   * those are merged on top of the global provider settings.
   */
  getPublicOAuthConfig(domain?: string): Record<string, unknown> {
    const providers = ['google', 'github', 'microsoft', 'facebook'];
    const result: Record<string, unknown> = {};

    const apps: Array<any> = this.configService.get('oauth.apps') ?? [];
    const domainEntry = domain
      ? apps.find((entry) => entry?.domain === domain)
      : undefined;

    for (const provider of providers) {
      const global = this.configService.get<Record<string, any>>(
        `oauth.${provider}`
      );
      if (!global) continue;

      const domainOverride = domainEntry?.[provider] ?? {};
      const merged = { ...global, ...domainOverride };

      if (!merged.enabled || !merged.clientId) continue;

      result[provider] = {
        clientId: merged.clientId,
        redirectUri: merged.redirectUri,
        scopes: merged.scopes,
        authorizationEndpoint: merged.authorizationEndpoint,
        enabled: true,
      };
    }

    return result;
  }
  async logout(token: string) {
    try {
      this.l.debug(`Logging out token`);

      // Find the token in the database
      const storedToken = await this.tokenRepo.findOne({
        where: { tokenData: token },
      });

      if (!storedToken) {
        this.l.debug('Token not found in database, may already be invalidated');
        return { message: 'Logged out', code: 0 };
      }

      // Revoke the token
      storedToken.revoked = true;
      await this.tokenRepo.save(storedToken);

      this.l.debug('Token revoked successfully');
      return { message: 'Logged out', code: 0 };
    } catch (e) {
      console.error('Error logging out:', e);
      if (e instanceof RpcException) throw e;
      throw new RpcException(e.message || e);
    }
  }
}
