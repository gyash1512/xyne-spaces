jest.mock('@xyne/shared', () => ({
  AccessType: { READ: 'READ', WRITE: 'WRITE', ADMIN: 'ADMIN' },
  OrgRole: { OWNER: 'OWNER', ADMIN: 'ADMIN', MEMBER: 'MEMBER' },
  WorkspaceRole: { OWNER: 'OWNER', ADMIN: 'ADMIN', MEMBER: 'MEMBER' },
  UserStatus: { ACTIVE: 'ACTIVE', INACTIVE: 'INACTIVE' },
}));
import jwt from 'jsonwebtoken';
import { OrgRole, UserStatus, WorkspaceRole } from '@xyne/shared';
import { authMiddleware, classifyTokenError, REFRESHABLE_AUTH_FAILURE_CODES } from '@/middleware/auth';
import { jwtService } from '../services/jwtService';
import { authSessionService } from '../services/authSessionService';
import { loadTokenUserAndOrgMemberData } from '@/bypassAcl/requestAuthServices';
import {
  isEmailDomainAllowed,
  EMAIL_DOMAIN_NOT_ALLOWED_ERROR,
  EMAIL_DOMAIN_NOT_ALLOWED_MESSAGE,
} from '@/services/emailDomainPolicy';

jest.mock('@/utils/logger', () => {
  const child = { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() };
  return {
    logger: { child: jest.fn(() => child), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
    loggerContext: { getStore: jest.fn(() => ({})), run: jest.fn((_ctx: any, cb: () => any) => cb()) },
  };
});
jest.mock('../services/jwtService', () => ({ jwtService: { verifyToken: jest.fn() } }));
jest.mock('../services/accessTokenService', () => ({
  workspaceTokenCookieName: (id: string) => `xyne_ws_${id}_token`,
  LAST_WORKSPACE_COOKIE: 'xyne_last_workspace',
}));
jest.mock('../services/authSessionService', () => ({ authSessionService: { isSessionRevoked: jest.fn() } }));
jest.mock('@/bypassAcl/requestAuthServices', () => ({ loadTokenUserAndOrgMemberData: jest.fn() }));
jest.mock('@/services/emailDomainPolicy', () => ({
  ...jest.requireActual('@/services/emailDomainPolicy'),
  isEmailDomainAllowed: jest.fn(),
}));
jest.mock('@/config/env', () => ({ config: { env: 'test', session: { expiryDays: 7 } } }));

const verifyToken = jwtService.verifyToken as jest.Mock;
const isSessionRevoked = authSessionService.isSessionRevoked as jest.Mock;
const loader = loadTokenUserAndOrgMemberData as jest.Mock;
const domainAllowed = isEmailDomainAllowed as jest.Mock;

const BARE = 'Bearer realm="xyne"';
const mockRes = (): any => {
  const res: any = { json: jest.fn(), setHeader: jest.fn(), cookie: jest.fn() };
  res.status = jest.fn().mockReturnValue(res);
  return res;
};
const mockReq = (overrides: any = {}): any => ({
  headers: { 'x-workspace-id': 'ws1' },
  cookies: { xyne_ws_ws1_token: 'tok-123456789012' },
  method: 'GET',
  path: '/x',
  ...overrides,
});
const payload = (o: any = {}) => ({ sub: 'p1', workspaceId: 'ws1', memberId: 'm1', exp: 1000, wsa: 'wsa', ...o });
const user = (o: any = {}) => ({
  id: 'u1',
  providerUserId: 'g1',
  email: 'a@b.com',
  name: 'A',
  displayName: 'AA',
  workspaceId: 'ws1',
  orgMemberId: 'm1',
  role: WorkspaceRole.MEMBER,
  authProvider: 'google',
  status: UserStatus.ACTIVE,
  leftAt: null,
  ...o,
});
const orgMember = (o: any = {}) => ({ role: OrgRole.MEMBER, leftAt: null, ...o });

const run = async (req: any = mockReq(), fn: 'authenticate' | 'authenticateWithBearer' = 'authenticate') => {
  const res = mockRes();
  const next = jest.fn();
  await authMiddleware[fn](req, res, next);
  return { res, next, req };
};
const expect401 = (res: any, code: string, message: string, error = 'Authentication required') => {
  expect(res.status).toHaveBeenCalledWith(401);
  expect(res.json).toHaveBeenCalledWith({ error, code, message });
};
const invalidChallenge = expect.stringContaining('error="invalid_token"');

beforeEach(() => {
  jest.clearAllMocks();
  verifyToken.mockReturnValue(payload());
  isSessionRevoked.mockResolvedValue(false);
  loader.mockResolvedValue([user(), orgMember()]);
  domainAllowed.mockReturnValue(true);
});

describe('auth middleware', () => {
  test('AC-1: authenticates a valid cookie token and calls next', async () => {
    const { res, next, req } = await run(mockReq({ cookies: { xyne_ws_ws1_token: 'tok-abc' } }));
    expect(next).toHaveBeenCalledTimes(1);
    expect(res.status).not.toHaveBeenCalled();
    expect(req.authToken).toBe('tok-abc');
    expect(req.user).toMatchObject({
      id: 'u1',
      googleId: 'g1',
      email: 'a@b.com',
      name: 'A',
      displayName: 'AA',
      workspaceId: 'ws1',
      role: WorkspaceRole.MEMBER,
      orgRole: OrgRole.MEMBER,
      memberId: 'm1',
      authProvider: 'google',
      wsa: 'wsa',
      tokenExpiresAt: 1000 * 1000,
    });
  });

  test('AC-2: missing token returns 401 TOKEN_MISSING', async () => {
    const { res, next } = await run(mockReq({ cookies: {} }));
    expect401(res, 'TOKEN_MISSING', 'Session token is missing');
    expect(res.setHeader).toHaveBeenCalledWith('WWW-Authenticate', BARE);
    expect(next).not.toHaveBeenCalled();
  });

  test('AC-3: expired and invalid tokens return 401 TOKEN_EXPIRED / TOKEN_INVALID', async () => {
    verifyToken.mockImplementation(() => {
      throw new Error('JWT token has expired');
    });
    let r = await run();
    expect401(r.res, 'TOKEN_EXPIRED', 'Token expired; refresh the session');
    expect(r.res.setHeader).toHaveBeenCalledWith('WWW-Authenticate', invalidChallenge);
    expect(r.next).not.toHaveBeenCalled();

    verifyToken.mockImplementation(() => {
      throw new Error('bad signature');
    });
    r = await run();
    expect401(r.res, 'TOKEN_INVALID', 'Token verification failed');
    expect(r.res.setHeader).toHaveBeenCalledWith('WWW-Authenticate', invalidChallenge);
    expect(r.next).not.toHaveBeenCalled();
  });

  test('AC-4: payload claims not matching request return 401 TOKEN_INVALID', async () => {
    for (const p of [payload({ memberId: undefined }), payload({ sub: undefined }), payload({ workspaceId: 'other' })]) {
      verifyToken.mockReturnValue(p);
      const { res, next } = await run();
      expect401(res, 'TOKEN_INVALID', 'Token payload is invalid');
      expect(next).not.toHaveBeenCalled();
    }
  });

  test('AC-5: revoked session returns 401 SESSION_REVOKED', async () => {
    verifyToken.mockReturnValue(payload({ sid: 's1' }));
    isSessionRevoked.mockResolvedValue(true);
    const { res, next } = await run();
    expect(isSessionRevoked).toHaveBeenCalledWith('s1');
    expect401(res, 'SESSION_REVOKED', 'Session has been logged out');
    expect(next).not.toHaveBeenCalled();

    jest.clearAllMocks();
    verifyToken.mockReturnValue(payload());
    loader.mockResolvedValue([user(), orgMember()]);
    domainAllowed.mockReturnValue(true);
    const r = await run();
    expect(isSessionRevoked).not.toHaveBeenCalled();
    expect(r.next).toHaveBeenCalledTimes(1);
  });

  test('AC-6: missing or mismatched user returns 401 TOKEN_INVALID', async () => {
    const cases: any[] = [
      [null, null],
      [user(), null],
      [user({ workspaceId: 'other' }), orgMember()],
      [user({ orgMemberId: 'other' }), orgMember()],
    ];
    for (const c of cases) {
      loader.mockResolvedValue(c);
      const { res, next } = await run();
      expect401(res, 'TOKEN_INVALID', 'User associated with this token no longer exists');
      expect(next).not.toHaveBeenCalled();
    }
  });

  test('AC-7: removed or deactivated user returns 401 USER_REMOVED', async () => {
    const cases: any[] = [
      [user({ leftAt: new Date() }), orgMember(), 'You have been removed from this workspace', 'User removed from workspace'],
      [user({ status: UserStatus.INACTIVE }), orgMember(), 'You have been removed from this workspace', 'User removed from workspace'],
      [user(), orgMember({ leftAt: new Date() }), 'You have been removed from this organization', 'User removed from organization'],
    ];
    for (const [u, o, message, error] of cases) {
      loader.mockResolvedValue([u, o]);
      const { res, next } = await run();
      expect401(res, 'USER_REMOVED', message, error);
      expect(next).not.toHaveBeenCalled();
    }
  });

  test('AC-8: disallowed email domain returns 401 EMAIL_DOMAIN_NOT_ALLOWED', async () => {
    domainAllowed.mockReturnValue(false);
    const { res, next } = await run();
    expect401(res, 'EMAIL_DOMAIN_NOT_ALLOWED', EMAIL_DOMAIN_NOT_ALLOWED_MESSAGE, EMAIL_DOMAIN_NOT_ALLOWED_ERROR);
    expect(next).not.toHaveBeenCalled();
  });

  test('AC-9: unexpected error returns 500', async () => {
    loader.mockRejectedValue(new Error('db'));
    const { res, next } = await run();
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({
      error: 'Authentication failed',
      message: 'Internal server error during authentication',
    });
    expect(next).not.toHaveBeenCalled();
  });

  test('AC-10: authenticateWithBearer uses a session JWT Bearer, ignores other Bearers', async () => {
    const sessionJwt = jwt.sign({ iss: 'xyne', aud: 'xyne-user' }, 'k');
    // session Bearer, no workspace header: token's own workspace
    let req = mockReq({ headers: { authorization: `Bearer ${sessionJwt}` }, cookies: {} });
    let r = await run(req, 'authenticateWithBearer');
    expect(verifyToken).toHaveBeenCalledWith(sessionJwt);
    expect(r.next).toHaveBeenCalledTimes(1);
    expect(req.authToken).toBe(sessionJwt);

    // non-session Bearer ignored: cookie is used
    jest.clearAllMocks();
    verifyToken.mockReturnValue(payload());
    loader.mockResolvedValue([user(), orgMember()]);
    domainAllowed.mockReturnValue(true);
    const other = jwt.sign({ iss: 'someone', aud: 'else' }, 'k');
    req = mockReq({ headers: { authorization: `Bearer ${other}`, 'x-workspace-id': 'ws1' } });
    r = await run(req, 'authenticateWithBearer');
    expect(verifyToken).toHaveBeenCalledWith('tok-123456789012');
    expect(r.next).toHaveBeenCalledTimes(1);

    // mismatching x-workspace-id
    jest.clearAllMocks();
    verifyToken.mockReturnValue(payload());
    req = mockReq({ headers: { authorization: `Bearer ${sessionJwt}`, 'x-workspace-id': 'ws2' }, cookies: {} });
    r = await run(req, 'authenticateWithBearer');
    expect401(r.res, 'TOKEN_INVALID', 'Token payload is invalid');
    expect(r.next).not.toHaveBeenCalled();
  });

  test('AC-11: cohort cookie and classifyTokenError/refreshable codes', async () => {
    let r = await run();
    expect(r.res.cookie).toHaveBeenCalledTimes(1);
    expect(r.res.cookie).toHaveBeenCalledWith('u_cohort', expect.stringMatching(/^\d{1,2}$/), expect.any(Object));
    const cohort = r.res.cookie.mock.calls[0][1];

    r = await run(mockReq({ cookies: { xyne_ws_ws1_token: 'tok-123456789012', u_cohort: cohort } }));
    expect(r.res.cookie).not.toHaveBeenCalled();
    expect(r.next).toHaveBeenCalledTimes(1);

    expect(classifyTokenError(new Error('JWT token has expired'))).toBe('TOKEN_EXPIRED');
    expect(classifyTokenError(new Error('other'))).toBe('TOKEN_INVALID');
    expect(classifyTokenError('JWT token has expired')).toBe('TOKEN_INVALID');
    expect([...REFRESHABLE_AUTH_FAILURE_CODES].sort()).toEqual(['TOKEN_EXPIRED', 'TOKEN_MISSING']);
  });

  test('AC-12: requireAdmin and requireAdminOrOwner 401/403/next', () => {
    const call = (fn: any, u?: any) => {
      const res = mockRes();
      const next = jest.fn();
      fn(mockReq({ user: u }), res, next);
      return { res, next };
    };
    for (const fn of [authMiddleware.requireAdmin, authMiddleware.requireAdminOrOwner]) {
      const { res, next } = call(fn);
      expect(res.status).toHaveBeenCalledWith(401);
      expect(next).not.toHaveBeenCalled();
    }

    let c = call(authMiddleware.requireAdmin, { role: 'member' });
    expect(c.res.status).toHaveBeenCalledWith(403);
    expect(c.res.json).toHaveBeenCalledWith(expect.objectContaining({ error: 'Admin access required' }));
    expect(c.next).not.toHaveBeenCalled();
    c = call(authMiddleware.requireAdmin, { role: 'admin' });
    expect(c.next).toHaveBeenCalledTimes(1);

    c = call(authMiddleware.requireAdminOrOwner, { role: WorkspaceRole.MEMBER, orgRole: OrgRole.MEMBER });
    expect(c.res.status).toHaveBeenCalledWith(403);
    expect(c.res.json).toHaveBeenCalledWith(expect.objectContaining({ error: 'Admin or owner access required' }));
    expect(c.next).not.toHaveBeenCalled();
    for (const u of [
      { orgRole: OrgRole.OWNER },
      { orgRole: OrgRole.ADMIN },
      { role: WorkspaceRole.OWNER },
      { role: WorkspaceRole.ADMIN },
    ]) {
      c = call(authMiddleware.requireAdminOrOwner, u);
      expect(c.next).toHaveBeenCalledTimes(1);
    }
  });
});
