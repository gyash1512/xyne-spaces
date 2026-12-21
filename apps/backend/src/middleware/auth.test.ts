import { UserStatus, OrgRole, WorkspaceRole } from '@xyne/shared';

jest.mock('@xyne/shared', () => ({
  UserStatus: { ACTIVE: 'ACTIVE', INACTIVE: 'INACTIVE' },
  OrgRole: { OWNER: 'OWNER', ADMIN: 'ADMIN', MEMBER: 'MEMBER' },
  WorkspaceRole: { OWNER: 'OWNER', ADMIN: 'ADMIN', MEMBER: 'MEMBER' },
  AccessType: { READ: 'READ', WRITE: 'WRITE', ADMIN: 'ADMIN' },
}));

jest.mock('@/utils/logger', () => {
  const logger: any = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };
  logger.child = () => logger;
  return { logger, loggerContext: { getStore: () => ({}), run: (_c: unknown, fn: () => void) => fn() } };
});
jest.mock('../services/jwtService', () => ({ jwtService: { verifyToken: jest.fn() } }));
jest.mock('../services/authSessionService', () => ({ authSessionService: { isSessionRevoked: jest.fn() } }));
jest.mock('../services/accessTokenService', () => ({
  LAST_WORKSPACE_COOKIE: 'xyne_last_workspace',
  workspaceTokenCookieName: (w: string) => `xyne_ws_${w}_token`,
}));
jest.mock('@/bypassAcl/requestAuthServices', () => ({ loadTokenUserAndOrgMemberData: jest.fn() }));
jest.mock('@/services/emailDomainPolicy', () => ({
  isEmailDomainAllowed: jest.fn(),
  EMAIL_DOMAIN_NOT_ALLOWED_ERROR: 'email_domain_not_allowed',
  EMAIL_DOMAIN_NOT_ALLOWED_MESSAGE: 'Your email domain is not allowed to sign in.',
}));
jest.mock('@/config/env', () => ({ config: { env: 'test', session: { expiryDays: 7 }, internalServiceSecret: 's3cret' } }));

import { authMiddleware, classifyTokenError, REFRESHABLE_AUTH_FAILURE_CODES } from './auth';
import { jwtService } from '../services/jwtService';
import { authSessionService } from '../services/authSessionService';
import { loadTokenUserAndOrgMemberData } from '@/bypassAcl/requestAuthServices';
import { isEmailDomainAllowed } from '@/services/emailDomainPolicy';

const verifyToken = jwtService.verifyToken as jest.Mock;
const isSessionRevoked = authSessionService.isSessionRevoked as jest.Mock;
const loader = loadTokenUserAndOrgMemberData as jest.Mock;
const domainAllowed = isEmailDomainAllowed as jest.Mock;

const mockReq = (headers: Record<string, string> = {}, cookies: Record<string, string> = {}): any => ({
  headers,
  cookies,
  method: 'GET',
  path: '/x',
});
const mockRes = (): any => ({
  status: jest.fn().mockReturnThis(),
  json: jest.fn(),
  setHeader: jest.fn(),
  cookie: jest.fn(),
});

const validReq = () => mockReq({ 'x-workspace-id': 'w1' }, { xyne_ws_w1_token: 'tok' });
const payload = (extra: Record<string, unknown> = {}) => ({
  sub: 'u1',
  workspaceId: 'w1',
  memberId: 'm1',
  sid: 's1',
  exp: 2000,
  ...extra,
});
const user = (extra: Record<string, unknown> = {}) => ({
  id: 'u1',
  email: 'a@b.com',
  workspaceId: 'w1',
  orgMemberId: 'm1',
  ...extra,
});
const orgMember = (extra: Record<string, unknown> = {}) => ({ role: OrgRole.MEMBER, ...extra });
const INVALID_HEADER = /^Bearer realm="xyne", error="invalid_token", error_description="[^"\\]*"$/;

const run = async (req: any = validReq()) => {
  const res = mockRes();
  const next = jest.fn();
  await authMiddleware.authenticate(req, res, next);
  return { req, res, next };
};

beforeEach(() => {
  jest.resetAllMocks();
  verifyToken.mockReturnValue(payload());
  isSessionRevoked.mockResolvedValue(false);
  loader.mockResolvedValue([user(), orgMember()]);
  domainAllowed.mockReturnValue(true);
});

describe('auth middleware authenticate', () => {
  it('AC-1: valid cookie JWT calls next and sets user context', async () => {
    const { req, res, next } = await run();
    expect(next).toHaveBeenCalledTimes(1);
    expect(res.status).not.toHaveBeenCalled();
    expect(verifyToken).toHaveBeenCalledWith('tok');
    expect(req.user).toEqual(
      expect.objectContaining({
        id: 'u1',
        email: 'a@b.com',
        workspaceId: 'w1',
        memberId: 'm1',
        orgRole: OrgRole.MEMBER,
        sid: 's1',
        tokenExpiresAt: 2000 * 1000,
      }),
    );
    expect(req.authToken).toBe('tok');
    expect(res.cookie).toHaveBeenCalledWith('u_cohort', expect.any(String), expect.any(Object));
  });

  it('AC-2: workspace falls back to xyne_last_workspace cookie', async () => {
    const { next, res } = await run(mockReq({}, { xyne_last_workspace: 'w1', xyne_ws_w1_token: 'tok' }));
    expect(next).toHaveBeenCalledTimes(1);
    expect(res.status).not.toHaveBeenCalled();
  });

  it('AC-3: missing token gives 401 TOKEN_MISSING with bare challenge', async () => {
    const { res, next } = await run(mockReq({ 'x-workspace-id': 'w1' }, {}));
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      error: 'Authentication required',
      code: 'TOKEN_MISSING',
      message: 'Session token is missing',
    });
    expect(res.setHeader).toHaveBeenCalledWith('WWW-Authenticate', 'Bearer realm="xyne"');
    expect(next).not.toHaveBeenCalled();
  });

  it('AC-4: expired JWT gives TOKEN_EXPIRED', async () => {
    verifyToken.mockImplementation(() => {
      throw new Error('JWT token has expired');
    });
    const { res, next } = await run();
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ code: 'TOKEN_EXPIRED' }));
    expect(res.setHeader.mock.calls[0][1]).toMatch(/error="invalid_token"/);
    expect(next).not.toHaveBeenCalled();
  });

  it('AC-5: other verify errors give TOKEN_INVALID', async () => {
    for (const thrown of [new Error('bad signature'), 'boom']) {
      verifyToken.mockImplementation(() => {
        throw thrown;
      });
      const { res, next } = await run();
      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ code: 'TOKEN_INVALID' }));
      expect(res.setHeader.mock.calls[0][1]).toMatch(/error="invalid_token"/);
      expect(next).not.toHaveBeenCalled();
    }
  });

  it('AC-6: claims not matching the request give TOKEN_INVALID', async () => {
    for (const p of [payload({ workspaceId: 'w2' }), payload({ memberId: undefined })]) {
      verifyToken.mockReturnValue(p);
      const { res, next } = await run();
      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ code: 'TOKEN_INVALID', message: 'Token payload is invalid' }),
      );
      expect(next).not.toHaveBeenCalled();
    }
    expect(loader).not.toHaveBeenCalled();
    expect(isSessionRevoked).not.toHaveBeenCalled();
  });

  it('AC-7: revoked session gives SESSION_REVOKED', async () => {
    isSessionRevoked.mockResolvedValue(true);
    const { res, next } = await run();
    expect(isSessionRevoked).toHaveBeenCalledWith('s1');
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ code: 'SESSION_REVOKED' }));
    expect(res.setHeader.mock.calls[0][1]).toMatch(/error="invalid_token"/);
    expect(next).not.toHaveBeenCalled();

    isSessionRevoked.mockClear();
    verifyToken.mockReturnValue(payload({ sid: undefined }));
    const second = await run();
    expect(isSessionRevoked).not.toHaveBeenCalled();
    expect(second.next).toHaveBeenCalledTimes(1);
  });

  it('AC-8: missing or mismatched user gives TOKEN_INVALID', async () => {
    const cases: unknown[][] = [
      [null, orgMember()],
      [user(), null],
      [user({ orgMemberId: 'other' }), orgMember()],
      [user({ workspaceId: 'w9' }), orgMember()],
    ];
    for (const c of cases) {
      loader.mockResolvedValue(c);
      const { res, next } = await run();
      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          code: 'TOKEN_INVALID',
          message: 'User associated with this token no longer exists',
        }),
      );
      expect(next).not.toHaveBeenCalled();
    }
  });

  it('AC-9: removed or deactivated user gives USER_REMOVED', async () => {
    const cases: Array<[unknown[], string]> = [
      [[user({ leftAt: new Date() }), orgMember()], 'User removed from workspace'],
      [[user({ status: UserStatus.INACTIVE }), orgMember()], 'User removed from workspace'],
      [[user(), orgMember({ leftAt: new Date() })], 'User removed from organization'],
    ];
    for (const [result, error] of cases) {
      loader.mockResolvedValue(result);
      const { res, next } = await run();
      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ code: 'USER_REMOVED', error }));
      expect(res.setHeader.mock.calls[0][1]).toMatch(/error="invalid_token"/);
      expect(next).not.toHaveBeenCalled();
    }
  });

  it('AC-10: blocked email domain gives EMAIL_DOMAIN_NOT_ALLOWED', async () => {
    domainAllowed.mockReturnValue(false);
    const { res, next } = await run();
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      error: 'email_domain_not_allowed',
      code: 'EMAIL_DOMAIN_NOT_ALLOWED',
      message: 'Your email domain is not allowed to sign in.',
    });
    expect(res.setHeader.mock.calls[0][1]).toMatch(/error="invalid_token"/);
    expect(next).not.toHaveBeenCalled();
  });

  it('AC-11: invalid_token challenge format', async () => {
    verifyToken.mockImplementation(() => {
      throw new Error('JWT token has expired');
    });
    const expired = await run();
    expect(expired.res.setHeader).toHaveBeenCalledWith('WWW-Authenticate', expect.stringMatching(INVALID_HEADER));

    verifyToken.mockReturnValue(payload());
    domainAllowed.mockReturnValue(false);
    const blocked = await run();
    const header = blocked.res.setHeader.mock.calls[0][1] as string;
    expect(header).toMatch(INVALID_HEADER);
    const description = header.match(/error_description="(.*)"$/)![1];
    expect(description).toBe('Your email domain is not allowed to sign in.');
    expect(description).not.toMatch(/["\\]/);
  });

  it('AC-12: classifyTokenError and REFRESHABLE_AUTH_FAILURE_CODES', () => {
    expect(classifyTokenError(new Error('JWT token has expired'))).toBe('TOKEN_EXPIRED');
    expect(classifyTokenError(new Error('other'))).toBe('TOKEN_INVALID');
    expect(classifyTokenError('JWT token has expired')).toBe('TOKEN_INVALID');
    expect(classifyTokenError(undefined)).toBe('TOKEN_INVALID');
    expect(REFRESHABLE_AUTH_FAILURE_CODES.size).toBe(2);
    expect(REFRESHABLE_AUTH_FAILURE_CODES.has('TOKEN_MISSING')).toBe(true);
    expect(REFRESHABLE_AUTH_FAILURE_CODES.has('TOKEN_EXPIRED')).toBe(true);
  });

  it('AC-13: Authorization header is ignored', async () => {
    const { res, next } = await run(
      mockReq({ 'x-workspace-id': 'w1', authorization: 'Bearer header-token' }, {}),
    );
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ code: 'TOKEN_MISSING' }));
    expect(verifyToken).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  });

  it('AC-14: unexpected error gives 500', async () => {
    loader.mockRejectedValue(new Error('db down'));
    const { res, next } = await run();
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({
      error: 'Authentication failed',
      message: 'Internal server error during authentication',
    });
    expect(next).not.toHaveBeenCalled();
  });
});

void WorkspaceRole;
