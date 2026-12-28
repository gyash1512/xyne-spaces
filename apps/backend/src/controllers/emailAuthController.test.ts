const mockRedis = { ttl: jest.fn(), incr: jest.fn(), expire: jest.fn(), decr: jest.fn() };
const mockRedisService = { get: jest.fn(), set: jest.fn(), del: jest.fn(), getClient: jest.fn() };
const mockPrisma = { user: { findUnique: jest.fn() }, orgMember: { findUnique: jest.fn() } };
const mockPw = {
  hashPassword: jest.fn(),
  validatePasswordComplexity: jest.fn(),
  generateSixDigitCode: jest.fn(),
  verifyEmailPassword: jest.fn(),
};
const mockSvc = {
  completeEmailLoginInWorkspaceData: jest.fn(),
  findLoginPendingInvitationData: jest.fn(),
  findLoginMemberWorkspacesData: jest.fn(),
  findOrgMemberForLogin: jest.fn(),
  getLoginPasswordHash: jest.fn(),
  setLoginPasswordHash: jest.fn(),
  isEmailDomainAllowed: jest.fn(),
  sendEmail: jest.fn(),
  setPasswordHash: jest.fn(),
  getPasswordHash: jest.fn(),
  migrateLegacyIdentity: jest.fn(),
  findAuthIdentityByEmail: jest.fn(),
  revokeAllForOrgMember: jest.fn(),
  deviceKeyRequiredAnswer: jest.fn(),
};

jest.mock('@xyne/shared', () => ({ AuthProvider: { EMAIL: 'EMAIL', GOOGLE: 'GOOGLE', MICROSOFT: 'MICROSOFT' } }));
jest.mock('@xyne/spec', () => ({ api: { authV2: new Proxy({}, { get: (_t, k) => ({ name: k }) }) } }));
jest.mock('@/framework/api', () => ({
  controller: (contract: unknown, a: any, b?: any) => ({ contract, fn: typeof a === 'function' ? a : b }),
  ContractError: class ContractError extends Error {
    constructor(readonly status: number, readonly body: any, readonly cookies?: unknown, readonly headers?: any) {
      super(String(body?.error ?? body?.message));
      this.name = 'ContractError';
    }
  },
}));
jest.mock('@/utils/pendingAuthToken', () => ({ signPendingAuthToken: () => 'pending-token' }));
jest.mock('@/services/authSessionService', () => ({
  authSessionService: { revokeAllForOrgMember: (...a: unknown[]) => mockSvc.revokeAllForOrgMember(...a) },
  AuthSessionRevokeReason: { PASSWORD_CHANGED: 'PASSWORD_CHANGED', PASSWORD_RESET: 'PASSWORD_RESET' },
}));
jest.mock('@/services/loginCompletionService', () => ({
  deviceKeyRequiredAnswer: (...a: unknown[]) => mockSvc.deviceKeyRequiredAnswer(...a),
}));
jest.mock('@/services/userService', () => ({
  UserService: class {
    findAuthIdentityByEmail(...a: unknown[]) {
      return mockSvc.findAuthIdentityByEmail(...a);
    }
  },
}));
jest.mock('@/utils/passwordUtils', () => ({
  hashPassword: (...a: unknown[]) => mockPw.hashPassword(...a),
  validatePasswordComplexity: (...a: unknown[]) => mockPw.validatePasswordComplexity(...a),
  generateSixDigitCode: (...a: unknown[]) => mockPw.generateSixDigitCode(...a),
  verifyEmailPassword: (...a: unknown[]) => mockPw.verifyEmailPassword(...a),
  DUMMY_PASSWORD_HASH: 'dummy-hash',
}));
jest.mock('@/database/client', () => ({ DatabaseClient: { getInstance: () => mockPrisma } }));
jest.mock('@/bypassAcl/appCoreServices', () => ({
  completeEmailLoginInWorkspaceData: (...a: unknown[]) => mockSvc.completeEmailLoginInWorkspaceData(...a),
  findLoginPendingInvitationData: (...a: unknown[]) => mockSvc.findLoginPendingInvitationData(...a),
  findLoginMemberWorkspacesData: (...a: unknown[]) => mockSvc.findLoginMemberWorkspacesData(...a),
}));
jest.mock('@/bypassAcl/authServices', () => ({
  findOrgMemberForLogin: (...a: unknown[]) => mockSvc.findOrgMemberForLogin(...a),
  getLoginPasswordHash: (...a: unknown[]) => mockSvc.getLoginPasswordHash(...a),
  setLoginPasswordHash: (...a: unknown[]) => mockSvc.setLoginPasswordHash(...a),
}));
jest.mock('@/config/env', () => ({ config: { env: 'test' } }));
jest.mock('@/services/emailDomainPolicy', () => ({
  EMAIL_DOMAIN_NOT_ALLOWED_ERROR: 'email_domain_not_allowed',
  EMAIL_DOMAIN_NOT_ALLOWED_MESSAGE: 'Domain not allowed',
  isEmailDomainAllowed: (...a: unknown[]) => mockSvc.isEmailDomainAllowed(...a),
}));
jest.mock('@/services/email/factory', () => ({ emailService: { sendEmail: (...a: unknown[]) => mockSvc.sendEmail(...a) } }));
jest.mock('@/services/redisService', () => ({
  redisService: {
    get: (...a: unknown[]) => mockRedisService.get(...a),
    set: (...a: unknown[]) => mockRedisService.set(...a),
    del: (...a: unknown[]) => mockRedisService.del(...a),
    getClient: () => mockRedis,
  },
}));
jest.mock('@/services/orgMemberCredentialService', () => ({
  setPasswordHash: (...a: unknown[]) => mockSvc.setPasswordHash(...a),
  getPasswordHash: (...a: unknown[]) => mockSvc.getPasswordHash(...a),
}));
jest.mock('@/services/legacyIdentityMigrationHelper', () => ({
  migrateLegacyIdentity: (...a: unknown[]) => mockSvc.migrateLegacyIdentity(...a),
}));
jest.mock('@/services/accessTokenService', () => ({ PENDING_AUTH_COOKIE: 'pending_auth' }));
jest.mock('@/utils/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

import { EmailAuthController } from '@/controllers/emailAuthController';

const orgMember = { memberId: 'm1', orgId: 'o1', leftAt: null };
const wsUser = { workspaceId: 'w1', name: 'Ann', role: 'MEMBER', workspace: { name: 'WS' } };
const mkReply = (): any => ({ cookie: jest.fn(), status: jest.fn() });
const loginInput = (body: Record<string, unknown> = {}): any => ({
  body: { email: ' Ann@Example.com ', password: 'Passw0rd!', ...body },
});

/** The handler's rejection (a ContractError), or fails the test if it resolved. */
async function rejection(p: Promise<unknown>): Promise<any> {
  try {
    await p;
  } catch (e) {
    return e;
  }
  throw new Error('expected the handler to reject');
}

describe('EmailAuthController', () => {
  let ctl: EmailAuthController;

  beforeEach(() => {
    jest.resetAllMocks();
    mockRedis.incr.mockResolvedValue(1);
    mockRedis.ttl.mockResolvedValue(0);
    mockRedisService.getClient.mockReturnValue(mockRedis);
    mockRedisService.get.mockResolvedValue(null);
    mockRedisService.set.mockResolvedValue(undefined);
    mockRedisService.del.mockResolvedValue(undefined);
    mockSvc.isEmailDomainAllowed.mockReturnValue(true);
    mockSvc.findOrgMemberForLogin.mockResolvedValue(orgMember);
    mockSvc.getLoginPasswordHash.mockResolvedValue('stored-hash');
    mockPw.verifyEmailPassword.mockResolvedValue(true);
    mockPw.validatePasswordComplexity.mockReturnValue(null);
    mockPw.hashPassword.mockResolvedValue('new-hash');
    mockPw.generateSixDigitCode.mockReturnValue('123456');
    mockSvc.findAuthIdentityByEmail.mockResolvedValue(null);
    mockSvc.findLoginMemberWorkspacesData.mockResolvedValue([wsUser]);
    mockSvc.findLoginPendingInvitationData.mockResolvedValue(null);
    mockSvc.completeEmailLoginInWorkspaceData.mockResolvedValue(undefined);
    mockSvc.migrateLegacyIdentity.mockResolvedValue(undefined);
    mockSvc.deviceKeyRequiredAnswer.mockReturnValue(null);
    mockSvc.revokeAllForOrgMember.mockResolvedValue(undefined);
    mockSvc.setPasswordHash.mockResolvedValue(undefined);
    mockSvc.setLoginPasswordHash.mockResolvedValue(undefined);
    mockSvc.sendEmail.mockResolvedValue({ success: true });
    ctl = new EmailAuthController();
  });

  test('AC-34: login happy path', async () => {
    const reply = mkReply();
    const input = loginInput();
    const body = await (ctl.login as any).fn(input, reply);
    expect(body).toEqual({
      success: true,
      workspaces: [{ id: 'w1', name: 'WS', role: 'MEMBER' }],
      pendingUserData: { email: 'ann@example.com', name: 'Ann' },
      userExistsButRemoved: false,
      autoLoginWorkspace: 'w1',
    });
    expect(reply.cookie).toHaveBeenCalledWith(
      'pending_auth',
      'pending-token',
      expect.objectContaining({ httpOnly: true, secure: false, sameSite: 'strict', path: '/', maxAge: 600000 })
    );
    expect(mockSvc.completeEmailLoginInWorkspaceData).toHaveBeenCalledWith(input, reply, wsUser, {
      sameSite: 'strict',
      secure: false,
    });
    expect(mockSvc.findOrgMemberForLogin).toHaveBeenCalledWith('ann@example.com');
    // the email attempt counters are cleared on success
    expect(mockRedisService.del).toHaveBeenCalledWith('emaillogin:attempts:ann@example.com');
    expect(mockRedisService.del).toHaveBeenCalledWith('emaillogin:lock:ann@example.com');
  });

  test('AC-34: login with several workspaces or a pending invitation', async () => {
    mockSvc.findLoginMemberWorkspacesData.mockResolvedValue([wsUser, { ...wsUser, workspaceId: 'w2', workspace: null }]);
    const multi = await (ctl.login as any).fn(loginInput(), mkReply());
    expect(multi.workspaces).toEqual([
      { id: 'w1', name: 'WS', role: 'MEMBER' },
      { id: 'w2', name: 'w2', role: 'MEMBER' },
    ]);
    expect(multi.autoLoginWorkspace).toBeUndefined();
    expect(mockSvc.completeEmailLoginInWorkspaceData).not.toHaveBeenCalled();

    mockSvc.findLoginMemberWorkspacesData.mockResolvedValue([]);
    mockSvc.findLoginPendingInvitationData.mockResolvedValue({ invitationId: 'inv-1' });
    const reply = mkReply();
    const invited = await (ctl.login as any).fn(loginInput({ invitationId: ' inv-1 ' }), reply);
    expect(invited).toMatchObject({ success: true, invitationPending: true, invitationId: 'inv-1', workspaces: [] });
    expect(mockSvc.findLoginPendingInvitationData).toHaveBeenCalledWith('inv-1', 'ann@example.com');
    expect(reply.status).toHaveBeenCalledWith(200);
    expect(reply.cookie).toHaveBeenCalledTimes(1);
  });

  test('AC-35: login input validation errors', async () => {
    for (const body of [{ email: '' }, { password: '' }, { email: undefined }, { password: undefined }]) {
      const err = await rejection((ctl.login as any).fn(loginInput(body), mkReply()));
      expect(err.status).toBe(400);
      expect(err.body.error).toBe('Missing credentials');
    }
    const long = await rejection((ctl.login as any).fn(loginInput({ password: 'x'.repeat(129) }), mkReply()));
    expect(long.status).toBe(400);
    expect(long.body.error).toBe('Invalid credentials');

    mockSvc.isEmailDomainAllowed.mockReturnValue(false);
    const domain = await rejection((ctl.login as any).fn(loginInput(), mkReply()));
    expect(domain.status).toBe(403);
    expect(domain.body.error).toBe('email_domain_not_allowed');
    expect(mockSvc.findOrgMemberForLogin).not.toHaveBeenCalled();
  });

  test('AC-36: login auth failures', async () => {
    // unknown user: the password is still checked against the dummy hash
    mockSvc.findOrgMemberForLogin.mockResolvedValue(null);
    const unknown = await rejection((ctl.login as any).fn(loginInput(), mkReply()));
    expect(unknown.status).toBe(401);
    expect(unknown.body.error).toBe('Invalid credentials');
    expect(mockPw.verifyEmailPassword).toHaveBeenCalledWith('Passw0rd!', 'dummy-hash');

    // wrong password
    mockSvc.findOrgMemberForLogin.mockResolvedValue(orgMember);
    mockPw.verifyEmailPassword.mockResolvedValue(false);
    const wrong = await rejection((ctl.login as any).fn(loginInput(), mkReply()));
    expect(wrong.status).toBe(401);
    expect(wrong.body).toEqual(unknown.body);

    // no password set / member who left
    mockSvc.getLoginPasswordHash.mockResolvedValue(null);
    expect((await rejection((ctl.login as any).fn(loginInput(), mkReply()))).status).toBe(401);
    mockSvc.findOrgMemberForLogin.mockResolvedValue({ ...orgMember, leftAt: new Date() });
    expect((await rejection((ctl.login as any).fn(loginInput(), mkReply()))).status).toBe(401);
    expect(mockSvc.completeEmailLoginInWorkspaceData).not.toHaveBeenCalled();
  });

  test('AC-36: login is locked out after too many attempts and refuses SSO accounts', async () => {
    mockRedisService.get.mockResolvedValue('1');
    mockRedis.ttl.mockResolvedValue(42);
    const locked = await rejection((ctl.login as any).fn(loginInput(), mkReply()));
    expect(locked.status).toBe(429);
    expect(locked.headers).toEqual({ 'Retry-After': '42' });

    mockRedisService.get.mockResolvedValue(null);
    mockSvc.findAuthIdentityByEmail.mockResolvedValue({ authProvider: 'GOOGLE' });
    const sso = await rejection((ctl.login as any).fn(loginInput(), mkReply()));
    expect(sso.status).toBe(403);
    expect(sso.body.error).toBe('provider_mismatch');
  });

  test('AC-37: login service error', async () => {
    mockSvc.findOrgMemberForLogin.mockRejectedValue(new Error('db down'));
    const err = await rejection((ctl.login as any).fn(loginInput(), mkReply()));
    expect(err.status).toBe(500);
    expect(err.body.error).toBe('Login failed');

    mockSvc.findOrgMemberForLogin.mockResolvedValue(orgMember);
    mockPw.verifyEmailPassword.mockRejectedValue(new Error('hash failure'));
    expect((await rejection((ctl.login as any).fn(loginInput(), mkReply()))).status).toBe(500);

    mockPw.verifyEmailPassword.mockResolvedValue(true);
    mockSvc.findLoginMemberWorkspacesData.mockRejectedValue(new Error('boom'));
    expect((await rejection((ctl.login as any).fn(loginInput(), mkReply()))).status).toBe(500);

    // a device-key refusal keeps its own status and body
    mockSvc.deviceKeyRequiredAnswer.mockReturnValue({ status: 428, body: { error: 'device_key_required' } });
    const dk = await rejection((ctl.login as any).fn(loginInput(), mkReply()));
    expect(dk.status).toBe(428);
    expect(dk.body).toEqual({ error: 'device_key_required' });
  });

  describe('AC-38: changePassword, requestResetCode and resetPassword', () => {
    const changeInput = (body: Record<string, unknown> = {}, user: any = { id: 'u1' }): any => ({
      user,
      body: { currentPassword: 'OldPass1!', newPassword: 'NewPass1!', ...body },
    });
    const prismaUser = () => {
      mockPrisma.user.findUnique.mockResolvedValue({ orgMemberId: 'm1', email: 'ann@example.com' });
      mockPrisma.orgMember.findUnique.mockResolvedValue(orgMember);
      mockSvc.getPasswordHash.mockResolvedValue('old-hash');
      mockPw.verifyEmailPassword.mockImplementation(async (pw: string) => pw === 'OldPass1!');
    };

    test('AC-38: changePassword, requestResetCode and resetPassword - changePassword happy path', async () => {
      prismaUser();
      const res = await (ctl.changePassword as any).fn(changeInput());
      expect(res).toEqual({ success: true, message: expect.any(String) });
      expect(mockSvc.setPasswordHash).toHaveBeenCalledWith({ memberId: 'm1', orgId: 'o1', passwordHash: 'new-hash' });
      expect(mockSvc.revokeAllForOrgMember).toHaveBeenCalledWith('m1', 'PASSWORD_CHANGED');
    });

    test('AC-38: changePassword, requestResetCode and resetPassword - changePassword errors', async () => {
      prismaUser();
      const status = async (input: any) => (await rejection((ctl.changePassword as any).fn(input))).status;
      expect(await status(changeInput({}, null))).toBe(401);
      expect(await status(changeInput({ currentPassword: '' }))).toBe(400);
      expect(await status(changeInput({ newPassword: '' }))).toBe(400);
      mockPw.validatePasswordComplexity.mockReturnValueOnce('too weak');
      const weak = await rejection((ctl.changePassword as any).fn(changeInput()));
      expect(weak.status).toBe(400);
      expect(weak.body).toEqual({ error: 'too weak' });
      expect(await status(changeInput({ currentPassword: 'WrongPass1!' }))).toBe(401);
      expect(await status(changeInput({ newPassword: 'OldPass1!' }))).toBe(400);
      mockSvc.getPasswordHash.mockResolvedValue(null);
      expect(await status(changeInput())).toBe(400);
      mockPrisma.user.findUnique.mockResolvedValue({ orgMemberId: null });
      expect(await status(changeInput())).toBe(404);
      mockPrisma.user.findUnique.mockRejectedValue(new Error('db'));
      expect(await status(changeInput())).toBe(500);
      expect(mockSvc.setPasswordHash).not.toHaveBeenCalled();
      expect(mockSvc.revokeAllForOrgMember).not.toHaveBeenCalled();
    });

    const SENT = { success: true, message: 'If an account exists, a reset code has been sent.' };

    test('AC-38: changePassword, requestResetCode and resetPassword - requestResetCode happy path and uniform responses', async () => {
      const res = await (ctl.requestResetCode as any).fn({ body: { email: ' Ann@Example.com ' } });
      expect(res).toEqual(SENT);
      expect(mockRedisService.set).toHaveBeenCalledWith('pwdreset:code:ann@example.com', JSON.stringify({ code: '123456' }), 900);
      expect(mockRedisService.set).toHaveBeenCalledWith('pwdreset:ratelimit:ann@example.com', '1', 60);
      expect(mockSvc.sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: 'ann@example.com' }));

      // unknown account, disallowed domain, rate limited and over the daily cap: same answer, no email
      mockSvc.sendEmail.mockClear();
      mockSvc.findOrgMemberForLogin.mockResolvedValue(null);
      expect(await (ctl.requestResetCode as any).fn({ body: { email: 'x@example.com' } })).toEqual(SENT);
      mockSvc.findOrgMemberForLogin.mockResolvedValue(orgMember);
      mockSvc.isEmailDomainAllowed.mockReturnValue(false);
      expect(await (ctl.requestResetCode as any).fn({ body: { email: 'x@example.com' } })).toEqual(SENT);
      mockSvc.isEmailDomainAllowed.mockReturnValue(true);
      mockRedisService.get.mockResolvedValue('1');
      expect(await (ctl.requestResetCode as any).fn({ body: { email: 'x@example.com' } })).toEqual(SENT);
      mockRedisService.get.mockResolvedValue(null);
      mockRedis.incr.mockResolvedValue(6);
      expect(await (ctl.requestResetCode as any).fn({ body: { email: 'x@example.com' } })).toEqual(SENT);
      expect(mockSvc.sendEmail).not.toHaveBeenCalled();
    });

    test('AC-38: changePassword, requestResetCode and resetPassword - requestResetCode errors', async () => {
      const missing = await rejection((ctl.requestResetCode as any).fn({ body: { email: '' } }));
      expect(missing.status).toBe(400);
      expect(missing.body).toEqual({ error: 'Email is required' });

      mockSvc.sendEmail.mockResolvedValue({ success: false });
      const failed = await rejection((ctl.requestResetCode as any).fn({ body: { email: 'ann@example.com' } }));
      expect(failed.status).toBe(500);
      expect(mockRedisService.del).toHaveBeenCalledWith('pwdreset:code:ann@example.com');

      mockSvc.findOrgMemberForLogin.mockRejectedValue(new Error('db'));
      expect((await rejection((ctl.requestResetCode as any).fn({ body: { email: 'ann@example.com' } }))).status).toBe(500);
    });

    const resetInput = (body: Record<string, unknown> = {}): any => ({
      body: { email: 'Ann@Example.com', code: '123456', newPassword: 'NewPass1!', ...body },
    });

    test('AC-38: changePassword, requestResetCode and resetPassword - resetPassword happy path', async () => {
      mockRedis.incr.mockResolvedValue(1);
      mockRedisService.get.mockResolvedValue(JSON.stringify({ code: '123456' }));
      mockSvc.getLoginPasswordHash.mockResolvedValue(null);
      const res = await (ctl.resetPassword as any).fn(resetInput());
      expect(res).toEqual({ success: true, message: expect.any(String) });
      expect(mockSvc.setLoginPasswordHash).toHaveBeenCalledWith({ memberId: 'm1', orgId: 'o1', passwordHash: 'new-hash' });
      expect(mockSvc.revokeAllForOrgMember).toHaveBeenCalledWith('m1', 'PASSWORD_RESET');
      expect(mockRedisService.del).toHaveBeenCalledWith('pwdreset:code:ann@example.com');
      expect(mockRedisService.del).toHaveBeenCalledWith('pwdreset:attempts:ann@example.com');
    });

    test('AC-38: changePassword, requestResetCode and resetPassword - resetPassword errors', async () => {
      const run = async (input: any) => rejection((ctl.resetPassword as any).fn(input));
      for (const body of [{ email: '' }, { code: '' }, { newPassword: '' }]) {
        expect((await run(resetInput(body))).status).toBe(400);
      }
      mockPw.validatePasswordComplexity.mockReturnValueOnce('too weak');
      expect((await run(resetInput())).body).toEqual({ error: 'too weak' });

      // no stored code / unparseable code
      mockRedisService.get.mockResolvedValue(null);
      expect((await run(resetInput())).body).toEqual({ error: 'Invalid or expired code' });
      mockRedisService.get.mockResolvedValue('not json');
      expect((await run(resetInput())).body).toEqual({ error: 'Invalid or expired code' });

      // wrong code, then the attempt that exhausts the cap
      mockRedisService.get.mockResolvedValue(JSON.stringify({ code: '123456' }));
      expect((await run(resetInput({ code: '000000' }))).body).toEqual({ error: 'Invalid code' });
      mockRedis.incr.mockResolvedValue(3);
      expect((await run(resetInput({ code: '000000' }))).body.error).toMatch(/Too many failed attempts/);
      mockRedis.incr.mockResolvedValue(4);
      expect((await run(resetInput())).body.error).toMatch(/Too many failed attempts/);
      expect(mockRedisService.del).toHaveBeenCalledWith('pwdreset:code:ann@example.com');

      // unknown account, same-as-old password, disallowed domain
      mockRedis.incr.mockResolvedValue(1);
      mockSvc.findOrgMemberForLogin.mockResolvedValue(null);
      expect((await run(resetInput())).body).toEqual({ error: 'Account not found' });
      mockSvc.findOrgMemberForLogin.mockResolvedValue(orgMember);
      mockSvc.getLoginPasswordHash.mockResolvedValue('old-hash');
      mockPw.verifyEmailPassword.mockResolvedValue(true);
      expect((await run(resetInput())).status).toBe(400);
      mockSvc.isEmailDomainAllowed.mockReturnValue(false);
      expect((await run(resetInput())).body).toEqual({ error: 'Invalid or expired code' });

      mockSvc.isEmailDomainAllowed.mockReturnValue(true);
      mockRedis.incr.mockRejectedValue(new Error('redis down'));
      expect((await run(resetInput())).status).toBe(500);
      expect(mockSvc.setLoginPasswordHash).not.toHaveBeenCalled();
    });
  });
});
