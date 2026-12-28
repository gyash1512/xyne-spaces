const mockM = {
  getElectronExchangeOrgRoleData: jest.fn(),
  getLastWorkspaceAccessForRefreshData: jest.fn(),
  hasWorkspaceAccessForRefreshData: jest.fn(),
  loginToWorkspaceData: jest.fn(),
  validateRefreshSessionData: jest.fn(),
  revokeClawDevices: jest.fn(),
  generateAuthUrl: jest.fn(),
  getToken: jest.fn(),
  verifyIdToken: jest.fn(),
  findAuthIdentityByEmail: jest.fn(),
  getWorkspacesByEmail: jest.fn(),
  userExistsButNoActiveWorkspaces: jest.fn(),
  revokeById: jest.fn(),
  clearAuthSessionCookie: jest.fn(),
  recordWorkspaceAccess: jest.fn(),
  revokeOnLogout: jest.fn(),
  trackLogout: jest.fn(),
  deviceKeyRequiredAnswer: jest.fn(),
  generateState: jest.fn(),
  isCodeUsed: jest.fn(),
  validateState: jest.fn(),
  deleteState: jest.fn(),
  markCodeAsUsed: jest.fn(),
  isValidCodeChallenge: jest.fn(),
  generateCodeVerifier: jest.fn(),
  generateCodeChallenge: jest.fn(),
  storeVerifier: jest.fn(),
  getAndDeleteVerifier: jest.fn(),
  getProviderLoginDenial: jest.fn(),
  isEmailDomainAllowed: jest.fn(),
  clearAccessCookies: jest.fn(),
  issueAccessCookies: jest.fn(),
  getRefreshTargetUserData: jest.fn(),
  assertCanCreateOrgForEmail: jest.fn(),
  findEnterpriseWorkspaceByEmailDomain: jest.fn(),
  migrateLegacyIdentity: jest.fn(),
  redisSet: jest.fn(),
};
const mockConfig: any = {
  env: 'test',
  email: { clientId: 'gid', clientSecret: 'gsecret' },
  allowedRedirectOrigins: '',
  pendingOAuthTokens: { redisKeyPrefix: 'pending:', ttlSeconds: 600 },
  googleAuthRedirectUri: '',
  backendUrl: 'https://api.example.com',
};
const FRONTEND = 'https://app.example.com';

jest.mock('@xyne/shared', () => ({
  AccessType: { READ: 'READ', WRITE: 'WRITE', ADMIN: 'ADMIN' },
  AuthProvider: { EMAIL: 'EMAIL', GOOGLE: 'GOOGLE', MICROSOFT: 'MICROSOFT' },
  OrgRole: { OWNER: 'OWNER', ADMIN: 'ADMIN', MEMBER: 'MEMBER' },
  UserStatus: { ACTIVE: 'ACTIVE', INACTIVE: 'INACTIVE' },
  WorkspaceType: { ENTERPRISE: 'ENTERPRISE', PERSONAL: 'PERSONAL' },
}));
jest.mock('@xyne/spec', () => ({
  api: { auth: new Proxy({}, { get: (_t, k) => ({ name: k }) }), authV2: new Proxy({}, { get: (_t, k) => ({ name: k }) }) },
}));
jest.mock('@/framework/api', () => ({
  controller: (contract: unknown, a: any, b?: any, c?: any) => ({ contract, fn: typeof a === 'function' ? a : typeof b === 'function' ? b : c }),
  redirect: (url: string) => ({ kind: 'REDIRECT', url }),
  ContractError: class ContractError extends Error {
    constructor(readonly status: number, readonly body: any, readonly cookies?: unknown, readonly headers?: any) {
      super(String(body?.error ?? body?.message));
      this.name = 'ContractError';
    }
  },
}));
jest.mock('@/framework/dashboardAccess', () => ({ orgCreationEnabled: () => 'org', resourceAccess: () => 'access' }));
jest.mock('@/bypassAcl/appCoreServices', () => ({
  getElectronExchangeOrgRoleData: mockM.getElectronExchangeOrgRoleData,
  getLastWorkspaceAccessForRefreshData: mockM.getLastWorkspaceAccessForRefreshData,
  hasWorkspaceAccessForRefreshData: mockM.hasWorkspaceAccessForRefreshData,
  loginToWorkspaceData: mockM.loginToWorkspaceData,
  validateRefreshSessionData: mockM.validateRefreshSessionData,
}));
jest.mock('@/bypassAcl/authServices', () => ({
  switchWorkspaceData: jest.fn(),
  ensureSelfDmForUserData: jest.fn(),
  getWorkspaceLandingChannelData: jest.fn(),
  getRefreshTargetUserData: mockM.getRefreshTargetUserData,
}));
jest.mock('@/services/clawAgentService', () => ({ revokeClawDevices: mockM.revokeClawDevices }));
jest.mock('google-auth-library', () => ({
  CodeChallengeMethod: { S256: 'S256' },
  OAuth2Client: class {
    generateAuthUrl(...a: unknown[]) {
      return mockM.generateAuthUrl(...a);
    }
    getToken(...a: unknown[]) {
      return mockM.getToken(...a);
    }
    verifyIdToken(...a: unknown[]) {
      return mockM.verifyIdToken(...a);
    }
  },
}));
jest.mock('@/utils/pendingAuthToken', () => ({ signPendingAuthToken: () => 'pending-token', verifyPendingAuthToken: jest.fn() }));
jest.mock('@/utils/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));
jest.mock('@/services/userService', () => ({
  UserService: class {
    findAuthIdentityByEmail(...a: unknown[]) {
      return mockM.findAuthIdentityByEmail(...a);
    }
    getWorkspacesByEmail(...a: unknown[]) {
      return mockM.getWorkspacesByEmail(...a);
    }
    userExistsButNoActiveWorkspaces(...a: unknown[]) {
      return mockM.userExistsButNoActiveWorkspaces(...a);
    }
  },
}));
jest.mock('@/services/authSessionService', () => ({
  authSessionService: {
    revokeById: mockM.revokeById,
    clearAuthSessionCookie: mockM.clearAuthSessionCookie,
    recordWorkspaceAccess: mockM.recordWorkspaceAccess,
    revokeOnLogout: mockM.revokeOnLogout,
  },
  AuthSessionRevokeReason: { WORKSPACE_ACCESS_LOST: 'WORKSPACE_ACCESS_LOST' },
  MissingDeviceKeyError: class MissingDeviceKeyError extends Error {},
}));
jest.mock('@/services/loginCompletionService', () => ({
  completeLogin: jest.fn(),
  deviceKeyRequiredAnswer: mockM.deviceKeyRequiredAnswer,
  respondDeviceKeyRequired: jest.fn(),
  trackLogout: mockM.trackLogout,
}));
jest.mock('@/services/oauthStateServiceV2', () => ({
  oauthStateServiceV2: {
    generateState: mockM.generateState,
    isCodeUsed: mockM.isCodeUsed,
    validateState: mockM.validateState,
    deleteState: mockM.deleteState,
    markCodeAsUsed: mockM.markCodeAsUsed,
  },
}));
jest.mock('@/services/pkceServiceV2', () => ({
  pkceServiceV2: {
    isValidCodeChallenge: mockM.isValidCodeChallenge,
    generateCodeVerifier: mockM.generateCodeVerifier,
    generateCodeChallenge: mockM.generateCodeChallenge,
    storeVerifier: mockM.storeVerifier,
    getAndDeleteVerifier: mockM.getAndDeleteVerifier,
  },
}));
jest.mock('@/controllers/microsoftAuthController', () => ({ MicrosoftAuthController: class {} }));
jest.mock('@/config/env', () => ({ config: mockConfig }));
jest.mock('@/services/emailDomainPolicy', () => ({
  EMAIL_DOMAIN_NOT_ALLOWED_ERROR: 'email_domain_not_allowed',
  EMAIL_DOMAIN_NOT_ALLOWED_MESSAGE: 'Domain not allowed',
  getProviderLoginDenial: mockM.getProviderLoginDenial,
  isEmailDomainAllowed: mockM.isEmailDomainAllowed,
}));
jest.mock('@/database/client', () => ({ DatabaseClient: { getInstance: () => ({}) } }));
jest.mock('@/services/accessTokenService', () => ({
  clearAccessCookies: mockM.clearAccessCookies,
  issueAccessCookies: mockM.issueAccessCookies,
  readWorkspaceJwt: jest.fn(),
  LAST_WORKSPACE_COOKIE: 'xyne_last_workspace',
  PENDING_AUTH_COOKIE: 'pending_auth',
}));
jest.mock('@/utils/publicUrls', () => ({
  getFrontendUrl: () => 'https://app.example.com',
  resolveConfiguredOAuthRedirectUrl: () => 'https://api.example.com/api/auth/exchange',
}));
jest.mock('@/services/organizationDomainService', () => ({
  OrganizationDomainConflictError: class extends Error {},
  isOrganizationPolicyError: jest.fn(),
  organizationDomainService: {
    assertCanCreateOrgForEmail: mockM.assertCanCreateOrgForEmail,
    findEnterpriseWorkspaceByEmailDomain: mockM.findEnterpriseWorkspaceByEmailDomain,
  },
}));
jest.mock('@/services/legacyIdentityMigrationHelper', () => ({ migrateLegacyIdentity: mockM.migrateLegacyIdentity }));
jest.mock('@/services/redisService', () => ({ redisService: { set: mockM.redisSet } }));
jest.mock('@/utils/onboardingCookie', () => ({ setOnboardingCookie: jest.fn() }));

import { AuthV2Controller } from '@/controllers/authV2Controller';

const mkReply = (): any => ({ cookie: jest.fn(), clearCookie: jest.fn(), status: jest.fn() });
const mkInput = (over: Record<string, any> = {}): any => ({
  query: {},
  body: {},
  cookies: {},
  headers: {},
  user: undefined,
  ...over,
});
const run = (handler: any, input: any, reply: any = mkReply()) => handler.fn(input, reply);
async function rejection(p: Promise<unknown>): Promise<any> {
  try {
    await p;
  } catch (e) {
    return e;
  }
  throw new Error('expected the handler to reject');
}
const redirectOf = (result: any): URL => {
  expect(result.kind).toBe('REDIRECT');
  return new URL(result.url);
};

describe('AuthV2Controller', () => {
  let ctl: AuthV2Controller;

  beforeEach(() => {
    jest.resetAllMocks();
    mockConfig.env = 'test';
    mockConfig.allowedRedirectOrigins = '';
    mockM.isValidCodeChallenge.mockReturnValue(true);
    mockM.generateCodeVerifier.mockReturnValue('verifier');
    mockM.generateCodeChallenge.mockReturnValue('challenge');
    mockM.generateState.mockResolvedValue('state-1');
    mockM.storeVerifier.mockResolvedValue(undefined);
    mockM.generateAuthUrl.mockReturnValue('https://accounts.google.com/auth?x=1');
    mockM.isCodeUsed.mockResolvedValue(false);
    mockM.validateState.mockResolvedValue({ platform: 'web', flowId: 'flow-1' });
    mockM.getAndDeleteVerifier.mockResolvedValue('verifier');
    mockM.getToken.mockResolvedValue({ tokens: { id_token: 'idt', refresh_token: 'rt', access_token: 'at' } });
    mockM.verifyIdToken.mockResolvedValue({
      getPayload: () => ({ sub: 'g1', email: 'ann@example.com', name: 'Ann', picture: 'pic', email_verified: true }),
    });
    mockM.getProviderLoginDenial.mockReturnValue(null);
    mockM.migrateLegacyIdentity.mockResolvedValue(undefined);
    mockM.findAuthIdentityByEmail.mockResolvedValue(null);
    mockM.getWorkspacesByEmail.mockResolvedValue([{ id: 'w1' }]);
    mockM.userExistsButNoActiveWorkspaces.mockResolvedValue(false);
    mockM.redisSet.mockResolvedValue(undefined);
    mockM.isEmailDomainAllowed.mockReturnValue(true);
    mockM.validateRefreshSessionData.mockResolvedValue({ id: 's1', orgMemberId: 'm1', refreshTokenExpiry: new Date(0) });
    mockM.hasWorkspaceAccessForRefreshData.mockResolvedValue(true);
    mockM.getLastWorkspaceAccessForRefreshData.mockResolvedValue({ workspaceId: 'w-last' });
    mockM.getRefreshTargetUserData.mockResolvedValue({ status: 'ACTIVE', leftAt: null, email: 'ann@example.com' });
    mockM.recordWorkspaceAccess.mockResolvedValue('wa1');
    mockM.issueAccessCookies.mockReturnValue({ expiresAt: 12345 });
    mockM.revokeById.mockResolvedValue(undefined);
    mockM.revokeOnLogout.mockResolvedValue(undefined);
    mockM.revokeClawDevices.mockResolvedValue(undefined);
    ctl = new AuthV2Controller();
  });

  describe('AC-39: initiateLogin, handleCallback, refreshSession and logout happy paths', () => {
    test('AC-39: initiateLogin, handleCallback, refreshSession and logout happy paths - initiateLogin redirects to Google and sets the state cookie', async () => {
      const reply = mkReply();
      const result = await run(ctl.initiateLogin, mkInput({ query: { platform: 'web' } }), reply);
      expect(result).toEqual({ kind: 'REDIRECT', url: 'https://accounts.google.com/auth?x=1' });
      expect(mockM.generateAuthUrl).toHaveBeenCalledWith(
        expect.objectContaining({ state: 'state-1', code_challenge: 'challenge', code_challenge_method: 'S256' })
      );
      expect(mockM.storeVerifier).toHaveBeenCalledWith('state-1', 'verifier');
      expect(reply.cookie).toHaveBeenCalledWith(
        'oauth_state',
        'state-1',
        expect.objectContaining({ httpOnly: true, sameSite: 'lax', secure: false, path: '/' })
      );
    });

    test('AC-39: initiateLogin, handleCallback, refreshSession and logout happy paths - initiateLogin for electron uses the client code challenge and stores no verifier', async () => {
      const result = await run(ctl.initiateLogin, mkInput({ query: { platform: 'electron', code_challenge: 'client-chal' } }));
      expect(result.kind).toBe('REDIRECT');
      expect(mockM.generateAuthUrl).toHaveBeenCalledWith(expect.objectContaining({ code_challenge: 'client-chal' }));
      expect(mockM.storeVerifier).not.toHaveBeenCalled();
    });

    test('AC-39: initiateLogin, handleCallback, refreshSession and logout happy paths - handleCallback single workspace redirects for auto-login', async () => {
      const reply = mkReply();
      const input = mkInput({ query: { code: 'c1', state: 'state-1' }, cookies: { oauth_state: 'state-1' } });
      const url = redirectOf(await run(ctl.handleCallback, input, reply));
      expect(url.origin).toBe(FRONTEND);
      expect(url.searchParams.get('success')).toBe('true');
      expect(url.searchParams.get('email')).toBe('ann@example.com');
      expect(url.searchParams.get('autoLoginWorkspace')).toBe('w1');
      expect(reply.cookie).toHaveBeenCalledWith('pending_auth', 'pending-token', expect.objectContaining({ httpOnly: true, sameSite: 'strict' }));
      expect(reply.clearCookie).toHaveBeenCalledWith('oauth_state', { path: '/' });
      expect(mockM.deleteState).toHaveBeenCalledWith('state-1');
      expect(mockM.markCodeAsUsed).toHaveBeenCalledWith('c1');
    });

    test('AC-39: initiateLogin, handleCallback, refreshSession and logout happy paths - handleCallback with several workspaces, a pending invitation and electron', async () => {
      const input = mkInput({ query: { code: 'c1', state: 'state-1' }, cookies: { oauth_state: 'state-1' } });
      mockM.getWorkspacesByEmail.mockResolvedValue([{ id: 'w1' }, { id: 'w2' }]);
      const multi = redirectOf(await run(ctl.handleCallback, input));
      expect(multi.searchParams.get('autoLoginWorkspace')).toBeNull();
      expect(JSON.parse(multi.searchParams.get('workspaces')!)).toEqual([{ id: 'w1' }, { id: 'w2' }]);

      const reply = mkReply();
      const invited = redirectOf(
        await run(ctl.handleCallback, mkInput({ ...input, cookies: { oauth_state: 'state-1', pending_invitation_id: 'inv-1' } }), reply)
      );
      expect(invited.pathname).toBe('/invite');
      expect(invited.searchParams.get('invitationId')).toBe('inv-1');
      expect(reply.clearCookie).toHaveBeenCalledWith('pending_invitation_id', { path: '/' });

      mockM.validateState.mockResolvedValue({ platform: 'electron', flowId: 'f' });
      const electron = redirectOf(await run(ctl.handleCallback, input));
      expect(electron.pathname).toBe('/launch');
      expect(electron.searchParams.get('code')).toBe('c1');
      expect(mockM.getToken).toHaveBeenCalledTimes(2);
    });

    test('AC-39: initiateLogin, handleCallback, refreshSession and logout happy paths - refreshSession mints new cookies', async () => {
      const reply = mkReply();
      const input = mkInput({ cookies: { xyne_last_workspace: 'w9' } });
      const result = await run(ctl.refreshSession, input, reply);
      expect(result).toEqual({
        success: true,
        workspaceId: 'w9',
        accessTokenExpiresAt: 12345,
        message: 'Session refreshed successfully',
      });
      expect(mockM.recordWorkspaceAccess).toHaveBeenCalledWith('s1', 'w9');
      expect(mockM.issueAccessCookies).toHaveBeenCalledWith(
        reply,
        expect.objectContaining({ sessionId: 's1', workspaceAccessId: 'wa1' })
      );
    });

    test('AC-39: initiateLogin, handleCallback, refreshSession and logout happy paths - refreshSession falls back to the last workspace when the cookie is not honoured', async () => {
      mockM.hasWorkspaceAccessForRefreshData.mockResolvedValue(false);
      const result = await run(ctl.refreshSession, mkInput({ cookies: { xyne_last_workspace: 'w-other' } }));
      expect(result.workspaceId).toBe('w-last');
      const noCookie = await run(ctl.refreshSession, mkInput());
      expect(noCookie.workspaceId).toBe('w-last');
    });

    test('AC-39: initiateLogin, handleCallback, refreshSession and logout happy paths - logout answers JSON or redirects', async () => {
      const reply = mkReply();
      const user = { id: 'u1', email: 'a@b.c', sid: 'sid-1', memberId: 'm1', workspaceId: 'w1' };
      const json = await run(ctl.logout, mkInput({ user, headers: { accept: 'application/json' } }), reply);
      expect(json).toEqual({ success: true, message: 'Logged out successfully' });
      expect(mockM.trackLogout).toHaveBeenCalled();
      expect(mockM.revokeClawDevices).toHaveBeenCalledWith('u1', 'w1');
      expect(mockM.revokeOnLogout).toHaveBeenCalledWith(expect.anything(), reply, { orgMemberId: 'm1', sessionId: 'sid-1' });
      expect(mockM.clearAccessCookies).toHaveBeenCalled();

      const html = await run(ctl.logout, mkInput({ headers: {} }));
      expect(html).toEqual({ kind: 'REDIRECT', url: FRONTEND });
      expect(mockM.revokeOnLogout).toHaveBeenLastCalledWith(expect.anything(), expect.anything(), { orgMemberId: undefined, sessionId: undefined });
    });
  });

  describe('AC-40: input validation errors', () => {
    test('AC-40: input validation errors - initiateLogin rejects electron without a valid code_challenge', async () => {
      mockM.isValidCodeChallenge.mockReturnValue(false);
      const err = await rejection(run(ctl.initiateLogin, mkInput({ query: { platform: 'electron' } })));
      expect(err.status).toBe(400);
      expect(err.body.error).toBe('invalid_request');
      expect(mockM.generateState).not.toHaveBeenCalled();
    });

    test('AC-40: input validation errors - handleCallback redirects with an error for bad input', async () => {
      const errorOf = async (input: any) => redirectOf(await run(ctl.handleCallback, input)).searchParams.get('error');
      expect(await errorOf(mkInput({ query: { error: 'access_denied', state: 's' } }))).toBe('oauth_error');
      expect(await errorOf(mkInput({ query: { state: 'state-1' } }))).toBe('missing_params');
      expect(await errorOf(mkInput({ query: { code: 'c1' } }))).toBe('missing_params');

      mockM.isCodeUsed.mockResolvedValue(true);
      expect(await errorOf(mkInput({ query: { code: 'c1', state: 'state-1' } }))).toBe('code_reused');
      mockM.isCodeUsed.mockResolvedValue(false);

      mockM.validateState.mockResolvedValue(null);
      expect(await errorOf(mkInput({ query: { code: 'c1', state: 'bad' } }))).toBe('invalid_state');
      mockM.validateState.mockResolvedValue({ platform: 'web', flowId: 'f' });

      // the state must match the oauth_state cookie
      expect(await errorOf(mkInput({ query: { code: 'c1', state: 'state-1' }, cookies: {} }))).toBe('invalid_state');
      expect(await errorOf(mkInput({ query: { code: 'c1', state: 'state-1' }, cookies: { oauth_state: 'other' } }))).toBe('invalid_state');
      expect(mockM.getToken).not.toHaveBeenCalled();

      const good = { query: { code: 'c1', state: 'state-1' }, cookies: { oauth_state: 'state-1' } };
      mockM.getAndDeleteVerifier.mockResolvedValue(null);
      expect(await errorOf(mkInput(good))).toBe('pkce_failed');
      mockM.getAndDeleteVerifier.mockResolvedValue('verifier');
      mockM.getToken.mockResolvedValue({ tokens: {} });
      expect(await errorOf(mkInput(good))).toBe('no_id_token');
    });

    test('AC-40: input validation errors - refreshSession rejects a missing refresh session cookie', async () => {
      mockM.validateRefreshSessionData.mockResolvedValue(null);
      const err = await rejection(run(ctl.refreshSession, mkInput()));
      expect(err.status).toBe(401);
      expect(err.body).toMatchObject({ error: 'Session expired', code: 'REFRESH_INVALID' });
      expect(mockM.issueAccessCookies).not.toHaveBeenCalled();
    });
  });

  describe('AC-41: auth failures and service errors', () => {
    test('AC-41: auth failures and service errors - refreshSession refuses an invalid session', async () => {
      // no workspace to refresh for
      mockM.getLastWorkspaceAccessForRefreshData.mockResolvedValue(null);
      expect((await rejection(run(ctl.refreshSession, mkInput()))).status).toBe(401);

      // the user left or is inactive: the session is revoked and cookies are cleared
      mockM.getLastWorkspaceAccessForRefreshData.mockResolvedValue({ workspaceId: 'w1' });
      for (const user of [null, { status: 'INACTIVE', leftAt: null, email: 'a@b.c' }, { status: 'ACTIVE', leftAt: new Date(), email: 'a@b.c' }]) {
        mockM.revokeById.mockClear();
        mockM.getRefreshTargetUserData.mockResolvedValue(user);
        const err = await rejection(run(ctl.refreshSession, mkInput()));
        expect(err.status).toBe(403);
        expect(err.body.code).toBe('WORKSPACE_ACCESS_DENIED');
        expect(mockM.revokeById).toHaveBeenCalledWith('s1', 'WORKSPACE_ACCESS_LOST');
      }
      expect(mockM.clearAuthSessionCookie).toHaveBeenCalled();
      expect(mockM.clearAccessCookies).toHaveBeenCalled();

      // disallowed email domain
      mockM.getRefreshTargetUserData.mockResolvedValue({ status: 'ACTIVE', leftAt: null, email: 'a@b.c' });
      mockM.isEmailDomainAllowed.mockReturnValue(false);
      const domain = await rejection(run(ctl.refreshSession, mkInput()));
      expect(domain.status).toBe(401);
      expect(domain.body.error).toBe('email_domain_not_allowed');

      // workspace access revoked
      mockM.isEmailDomainAllowed.mockReturnValue(true);
      mockM.recordWorkspaceAccess.mockResolvedValue(null);
      expect((await rejection(run(ctl.refreshSession, mkInput()))).status).toBe(401);
      expect(mockM.issueAccessCookies).not.toHaveBeenCalled();
    });

    test('AC-41: auth failures and service errors - refreshSession turns a service failure into a 500', async () => {
      mockM.validateRefreshSessionData.mockRejectedValue(new Error('db down'));
      const err = await rejection(run(ctl.refreshSession, mkInput()));
      expect(err.status).toBe(500);
      expect(err.body.error).toBe('Failed to refresh session');
    });

    test('AC-41: auth failures and service errors - handleCallback refuses provider mismatches and login denials', async () => {
      const input = mkInput({ query: { code: 'c1', state: 'state-1' }, cookies: { oauth_state: 'state-1' } });
      mockM.findAuthIdentityByEmail.mockResolvedValue({ providerUserId: 'someone-else', authProvider: 'MICROSOFT' });
      const mismatch = redirectOf(await run(ctl.handleCallback, input));
      expect(mismatch.searchParams.get('error')).toBe('provider_mismatch');
      expect(mismatch.searchParams.get('existingProvider')).toBe('MICROSOFT');

      mockM.getProviderLoginDenial.mockReturnValue({ error: 'email_not_verified', message: 'Verify your email' });
      const denied = redirectOf(await run(ctl.handleCallback, input));
      expect(denied.searchParams.get('error')).toBe('email_not_verified');
      expect(mockM.getWorkspacesByEmail).not.toHaveBeenCalled();
    });

    test('AC-41: auth failures and service errors - handleCallback and initiateLogin turn service errors into error redirects', async () => {
      const input = mkInput({ query: { code: 'c1', state: 'state-1' }, cookies: { oauth_state: 'state-1' } });
      mockM.getToken.mockRejectedValue(new Error('token exchange failed'));
      const cb = redirectOf(await run(ctl.handleCallback, input));
      expect(cb.searchParams.get('error')).toBe('callback_failed');
      expect(cb.searchParams.get('message')).toBe('token exchange failed');

      mockM.generateState.mockRejectedValue(new Error('redis down'));
      const init = redirectOf(await run(ctl.initiateLogin, mkInput({ query: { platform: 'web' } })));
      expect(init.searchParams.get('error')).toBe('oauth_init_failed');
      expect(init.searchParams.get('message')).toBe('redis down');
    });

    test('AC-41: auth failures and service errors - logout turns a service error into a 500 or a redirect', async () => {
      mockM.revokeOnLogout.mockRejectedValue(new Error('db down'));
      const err = await rejection(run(ctl.logout, mkInput({ headers: { accept: 'application/json' } })));
      expect(err.status).toBe(500);
      expect(err.body.error).toBe('Logout failed');

      const html = await run(ctl.logout, mkInput({ headers: {} }));
      expect(redirectOf(html).searchParams.get('error')).toBe('logout_failed');
    });
  });
});
