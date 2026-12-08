import { RpcException } from '@nestjs/microservices';
import { EmailAuthService } from './email-auth.service';
import { AuthActionPurpose } from '../email-auth/entities/auth-action-token.entity';

describe('EmailAuthService', () => {
  const user = {
    id: 'user-1',
    email: 'person@example.com',
    firstName: 'Pat',
    lastName: 'Example',
    emailVerifiedAt: null,
    password: 'old-hash',
    keyData: { salt: 'old-salt' },
  };
  let users: any;
  let actions: any;
  let sessions: any;
  let keyData: any;
  let email: any;
  let password: any;
  let service: EmailAuthService;
  let profileOwnershipVerifier: { resolveSelection: jest.Mock };
  let accountDeletionFence: { assertActiveAccount: jest.Mock };

  beforeEach(() => {
    users = {
      findOne: jest.fn().mockResolvedValue({ ...user }),
      save: jest.fn(async (value) => value),
    };
    actions = {
      update: jest.fn().mockResolvedValue({ affected: 1 }),
      save: jest.fn(async (value) => ({
        id: 'action-1',
        consumedAt: null,
        ...value,
      })),
      findOne: jest.fn(),
      delete: jest.fn().mockResolvedValue({ affected: 0 }),
    };
    sessions = {
      save: jest.fn(),
      update: jest.fn().mockResolvedValue({ affected: 2 }),
    };
    keyData = {
      save: jest.fn(async (value) => value),
    };
    email = {
      sendEmail: jest
        .fn()
        .mockResolvedValue({ success: true, messageId: 'mail-1' }),
    };
    password = {
      ensurePasswordConfirmation: jest.fn(),
      createNewHash: jest
        .fn()
        .mockReturnValue({ hash: 'new-hash', salt: 'new-salt' }),
    };
    profileOwnershipVerifier = {
      resolveSelection: jest.fn((_accountId, selectedProfile) =>
        Promise.resolve(selectedProfile || undefined)
      ),
    };
    accountDeletionFence = {
      assertActiveAccount: jest.fn().mockResolvedValue(undefined),
    };
    service = new EmailAuthService(
      users,
      actions,
      sessions,
      keyData,
      email,
      password,
      {
        issueForUser: jest.fn().mockReturnValue('session-token'),
      } as any,
      { assertAccountAccess: jest.fn().mockResolvedValue(undefined) } as any,
      profileOwnershipVerifier as any,
      accountDeletionFence as any
    );
  });

  it('sends verification from the trusted root-domain alias without exposing the token in storage', async () => {
    const result = await service.requestAction(
      'person@example.com',
      AuthActionPurpose.Verification,
      {
        appId: 'system-configurator',
        appName: 'HAI Computer',
        uiBaseUrl: 'https://hardware.hopefulaspirationsindustries.com',
        from: 'no-reply@hopefulaspirationsindustries.com',
        returnPath: '/',
      }
    );

    expect(result).toEqual({ accepted: true, sent: true });
    expect(actions.save).toHaveBeenCalledWith(
      expect.objectContaining({
        tokenHash: expect.stringMatching(/^[a-f0-9]{64}$/),
        appId: 'system-configurator',
      })
    );
    expect(email.sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        from: 'no-reply@hopefulaspirationsindustries.com',
        html: expect.stringContaining(
          'https://hardware.hopefulaspirationsindustries.com/auth/verify#token='
        ),
        text: expect.stringContaining('Continue securely:'),
      })
    );
    expect(JSON.stringify(actions.save.mock.calls)).not.toContain('#token=');
  });

  describe('hosted Statocyst verification link', () => {
    const statocyst = {
      appId: 'statocyst',
      appName: 'Statocyst',
      uiBaseUrl: 'https://play.statocyst.app',
      from: 'no-reply@statocyst.app',
      returnPath: '/',
    };
    const query = 'client_id=statocyst&state=s%26t';

    beforeEach(() => {
      process.env['OT_OAUTH_ISSUER'] = 'https://ot.example/';
    });
    afterEach(() => {
      delete process.env['OT_OAUTH_ISSUER'];
    });

    it('links to the OAuth server page with the token and authorize params in the query', async () => {
      await service.requestAction(
        'person@example.com',
        AuthActionPurpose.Verification,
        { ...statocyst, hostedAction: { clientId: 'statocyst', query } }
      );
      const html: string = email.sendEmail.mock.calls[0][0].html;
      const link = /https:\/\/ot\.example\/api\/oauth\/verify\?[^"'\s<]+/.exec(
        html.replace(/&amp;/g, '&')
      );
      expect(link).not.toBeNull();
      const url = new URL(link![0]);
      expect(url.searchParams.get('client_id')).toBe('statocyst');
      expect(url.searchParams.get('state')).toBe('s&t');
      expect(url.searchParams.get('token')).toMatch(/^[A-Za-z0-9_-]{40,}$/);
      expect(html).not.toContain('#token=');
    });

    it('keeps the fragment link for statocyst without a hosted action and for other purposes', async () => {
      await service.requestAction(
        'person@example.com',
        AuthActionPurpose.Verification,
        statocyst
      );
      expect(email.sendEmail.mock.calls[0][0].html).toContain(
        'https://play.statocyst.app/auth/verify#token='
      );
      actions.findOne.mockResolvedValue(null);
      await service.requestAction(
        'person@example.com',
        AuthActionPurpose.PasswordReset,
        { ...statocyst, hostedAction: { clientId: 'statocyst', query } }
      );
      expect(email.sendEmail.mock.calls[1][0].html).toContain(
        'https://play.statocyst.app/auth/reset-password#token='
      );
    });
  });

  it('returns an enumeration-safe accepted result for an unknown email', async () => {
    users.findOne.mockResolvedValue(null);
    await expect(
      service.requestAction(
        'missing@example.com',
        AuthActionPurpose.MagicLink,
        {
          appId: 'client-interface',
          appName: 'Optimistic Tanuki',
          uiBaseUrl: 'https://optimistic-tanuki.com',
          from: 'no-reply@optimistic-tanuki.com',
          returnPath: '/',
        }
      )
    ).resolves.toEqual({ accepted: true, sent: false });
    expect(email.sendEmail).not.toHaveBeenCalled();
  });

  it('preserves a recently issued action instead of invalidating it', async () => {
    actions.findOne.mockResolvedValue({
      id: 'recent-action',
      createdAt: new Date(Date.now() - 30_000),
      expiresAt: new Date(Date.now() + 15 * 60_000),
      consumedAt: null,
    });

    await expect(
      service.requestAction('person@example.com', AuthActionPurpose.MagicLink, {
        appId: 'client-interface',
        appName: 'Optimistic Tanuki',
        uiBaseUrl: 'https://optimistic-tanuki.com',
        from: 'no-reply@optimistic-tanuki.com',
      })
    ).resolves.toEqual({ accepted: true, sent: false });

    expect(actions.update).not.toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'user-1' }),
      expect.anything()
    );
    expect(actions.save).not.toHaveBeenCalled();
    expect(email.sendEmail).not.toHaveBeenCalled();
  });

  it('consumes verification once, marks the user verified, and issues an app-scoped session', async () => {
    actions.findOne.mockResolvedValue({
      id: 'action-1',
      purpose: AuthActionPurpose.Verification,
      appId: 'forgeofwill',
      expiresAt: new Date(Date.now() + 60_000),
      consumedAt: null,
      user: { ...user, keyData: { id: 'key-1', salt: 'old-salt' } },
    });

    await expect(
      service.consumeLoginAction(
        'raw-token',
        AuthActionPurpose.Verification,
        'b2222222-b222-4222-8222-b22222222222'
      )
    ).resolves.toEqual(
      expect.objectContaining({
        data: { newToken: 'session-token' },
        appId: 'forgeofwill',
      })
    );
    expect(users.save).toHaveBeenCalledWith(
      expect.objectContaining({ emailVerifiedAt: expect.any(Date) })
    );
    expect(profileOwnershipVerifier.resolveSelection).toHaveBeenCalledWith(
      'user-1',
      'b2222222-b222-4222-8222-b22222222222'
    );
    expect(actions.update).toHaveBeenCalledWith(
      { id: 'action-1', consumedAt: expect.anything() },
      expect.anything()
    );
  });

  it('does not consume an email action or mint a session for a fenced account', async () => {
    actions.findOne.mockResolvedValue({
      id: 'action-1',
      purpose: AuthActionPurpose.MagicLink,
      appId: 'forgeofwill',
      expiresAt: new Date(Date.now() + 60_000),
      consumedAt: null,
      user: { ...user },
    });
    const denied = new RpcException('ACCOUNT_DELETION_FENCED');
    accountDeletionFence.assertActiveAccount.mockRejectedValue(denied);

    await expect(
      service.consumeLoginAction('raw-token', AuthActionPurpose.MagicLink)
    ).rejects.toBe(denied);
    expect(actions.update).not.toHaveBeenCalled();
    expect(sessions.save).not.toHaveBeenCalled();
  });

  it('consumes a magic link before downstream profile work without issuing a session', async () => {
    actions.findOne.mockResolvedValue({
      id: 'action-1',
      purpose: AuthActionPurpose.MagicLink,
      appId: 'forgeofwill',
      returnPath: '/dashboard',
      expiresAt: new Date(Date.now() + 60_000),
      consumedAt: null,
      user: { ...user },
    });

    await expect(
      service.consumeLoginAction('raw-token', AuthActionPurpose.MagicLink)
    ).resolves.toEqual(
      expect.objectContaining({
        appId: 'forgeofwill',
        returnPath: '/dashboard',
        data: { userId: 'user-1', email: 'person@example.com' },
      })
    );
    expect(sessions.save).not.toHaveBeenCalled();
    expect(profileOwnershipVerifier.resolveSelection).toHaveBeenCalledWith(
      'user-1',
      undefined
    );
  });

  it('does not mint or persist a selected-profile session when ownership is denied', async () => {
    actions.findOne.mockResolvedValue({
      id: 'action-1',
      purpose: AuthActionPurpose.MagicLink,
      appId: 'forgeofwill',
      expiresAt: new Date(Date.now() + 60_000),
      consumedAt: null,
      user: { ...user },
    });
    const denied = new RpcException({
      code: 'SELECTED_PROFILE_OWNERSHIP_UNVERIFIED',
    });
    profileOwnershipVerifier.resolveSelection.mockRejectedValue(denied);

    await expect(
      service.consumeLoginAction(
        'raw-token',
        AuthActionPurpose.MagicLink,
        '22222222-2222-4222-8222-222222222222'
      )
    ).rejects.toBe(denied);
    expect(actions.update).not.toHaveBeenCalled();
    expect(users.save).not.toHaveBeenCalled();
    expect((service as any).tokenIssuer.issueForUser).not.toHaveBeenCalled();
    expect(sessions.save).not.toHaveBeenCalled();
  });

  it('keeps an age-gated login action reusable when account eligibility blocks access', async () => {
    actions.findOne.mockResolvedValue({
      id: 'action-1',
      purpose: AuthActionPurpose.MagicLink,
      appId: 'client-interface',
      returnPath: '/dashboard',
      expiresAt: new Date(Date.now() + 60_000),
      consumedAt: null,
      user: { ...user },
    });
    const eligibilityError = new RpcException({ code: 'AGE_CHECK_REQUIRED' });
    (service as any).guardianPermissions.assertAccountAccess.mockRejectedValue(
      eligibilityError
    );

    await expect(
      service.consumeLoginAction(
        'raw-token',
        AuthActionPurpose.MagicLink,
        undefined,
        'client-interface'
      )
    ).rejects.toBe(eligibilityError);
    expect(actions.update).not.toHaveBeenCalled();
    expect(users.save).not.toHaveBeenCalled();
    expect(sessions.save).not.toHaveBeenCalled();
  });

  it('confirms email verification without issuing a login session', async () => {
    actions.findOne.mockResolvedValue({
      id: 'action-1',
      purpose: AuthActionPurpose.Verification,
      appId: 'forgeofwill',
      returnPath: '/',
      expiresAt: new Date(Date.now() + 60_000),
      consumedAt: null,
      user: { ...user, keyData: { id: 'key-1', salt: 'old-salt' } },
    });

    await expect(service.confirmVerification('raw-token')).resolves.toEqual({
      message: 'Email verified',
      code: 0,
      appId: 'forgeofwill',
      returnPath: '/',
    });
    expect(users.save).toHaveBeenCalledWith(
      expect.objectContaining({ emailVerifiedAt: expect.any(Date) })
    );
    expect(sessions.save).not.toHaveBeenCalled();
  });

  it('rejects expired action tokens', async () => {
    actions.findOne.mockResolvedValue({
      id: 'action-1',
      purpose: AuthActionPurpose.MagicLink,
      expiresAt: new Date(Date.now() - 1),
      consumedAt: null,
      user: { ...user },
    });
    await expect(
      service.inspect('raw-token', AuthActionPurpose.MagicLink)
    ).rejects.toThrow(RpcException);
  });

  it('resets the password and revokes every existing session', async () => {
    actions.findOne.mockResolvedValue({
      id: 'action-1',
      appId: 'forgeofwill',
      purpose: AuthActionPurpose.PasswordReset,
      returnPath: '/',
      expiresAt: new Date(Date.now() + 60_000),
      consumedAt: null,
      user: { ...user, keyData: { id: 'key-1', salt: 'old-salt' } },
    });
    await expect(
      service.resetPassword('raw-token', 'new-password', 'new-password')
    ).resolves.toEqual(
      expect.objectContaining({ appId: 'forgeofwill', returnPath: '/' })
    );
    expect(users.save).toHaveBeenCalledWith(
      expect.objectContaining({
        password: 'new-hash',
        emailVerifiedAt: expect.any(Date),
      })
    );
    expect(keyData.save).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'key-1', salt: 'new-salt' })
    );
    expect(sessions.update).toHaveBeenCalledWith(
      { userId: 'user-1', revoked: false },
      { revoked: true }
    );
  });

  it('returns an RPC error when the reset token user has no key data', async () => {
    actions.findOne.mockResolvedValue({
      id: 'action-1',
      purpose: AuthActionPurpose.PasswordReset,
      expiresAt: new Date(Date.now() + 60_000),
      consumedAt: null,
      user: { ...user, keyData: null },
    });

    await expect(
      service.resetPassword('raw-token', 'new-password', 'new-password')
    ).rejects.toThrow(RpcException);
    expect(users.save).not.toHaveBeenCalled();
    expect(sessions.update).not.toHaveBeenCalled();
  });
});
