import { AccessType, OrgRole, WorkspaceRole } from '@xyne/shared';

jest.mock('@xyne/shared', () => ({
  UserStatus: { ACTIVE: 'ACTIVE', INACTIVE: 'INACTIVE' },
  OrgRole: { OWNER: 'OWNER', ADMIN: 'ADMIN', MEMBER: 'MEMBER' },
  WorkspaceRole: { OWNER: 'OWNER', ADMIN: 'ADMIN', MEMBER: 'MEMBER' },
  AccessType: { READ: 'READ', WRITE: 'WRITE', ADMIN: 'ADMIN' },
}));

const mockFindUnique = jest.fn();
const mockHasAccess = jest.fn();

jest.mock('../utils/logger', () => {
  const logger: any = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };
  logger.child = () => logger;
  return { logger, loggerContext: { getStore: () => ({}), run: (_c: unknown, fn: () => void) => fn() } };
});
jest.mock('../database/client', () => ({
  DatabaseClient: { getInstance: () => ({ resource: { findUnique: (...a: unknown[]) => mockFindUnique(...a) } }) },
}));
jest.mock('../database/repositories/index', () => ({
  repositories: { resourceAccess: { hasAccess: (...a: unknown[]) => mockHasAccess(...a) } },
}));

import { authorize, authorizePrivilegedOrResource } from './authorize';

const mockReq = (user?: Record<string, unknown>): any => ({ headers: {}, cookies: {}, method: 'GET', path: '/x', user });
const mockRes = (): any => ({
  status: jest.fn().mockReturnThis(),
  json: jest.fn(),
  setHeader: jest.fn(),
  cookie: jest.fn(),
});
const exec = async (mw: any, req: any) => {
  const res = mockRes();
  const next = jest.fn();
  await mw(req, res, next);
  return { res, next };
};
const plainUser = { id: 'u1', orgRole: OrgRole.MEMBER, role: WorkspaceRole.MEMBER };
const FORBIDDEN = 'You do not have the required permissions to access this resource';

beforeEach(() => {
  mockFindUnique.mockReset();
  mockHasAccess.mockReset();
});

describe('authorize', () => {
  it('AC-21: authorize allows, or denies unknown resource and anonymous', async () => {
    const mw = authorize('res', AccessType.READ);
    const anon = await exec(mw, mockReq());
    expect(anon.res.status).toHaveBeenCalledWith(401);
    expect(anon.next).not.toHaveBeenCalled();

    mockFindUnique.mockResolvedValue(null);
    const missing = await exec(mw, mockReq(plainUser));
    expect(missing.res.status).toHaveBeenCalledWith(403);
    expect(missing.res.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Resource not configured for access control.' }),
    );
    expect(missing.next).not.toHaveBeenCalled();

    mockFindUnique.mockResolvedValue({ id: 'r1' });
    mockHasAccess.mockResolvedValue(true);
    const ok = await exec(mw, mockReq(plainUser));
    expect(ok.next).toHaveBeenCalledTimes(1);
    expect(ok.res.status).not.toHaveBeenCalled();
    expect(mockFindUnique).toHaveBeenLastCalledWith({ where: { name: 'res' } });
    expect(mockHasAccess).toHaveBeenCalledWith('u1', 'r1', AccessType.READ);
  });

  it('AC-22: authorize denies without access and maps errors to 500', async () => {
    mockFindUnique.mockResolvedValue({ id: 'r1' });
    mockHasAccess.mockResolvedValue(false);
    for (const allowGroup of [true, false]) {
      const { res, next } = await exec(authorize('res', AccessType.READ, allowGroup), mockReq(plainUser));
      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ message: FORBIDDEN }));
      expect(next).not.toHaveBeenCalled();
    }

    mockFindUnique.mockRejectedValue(new Error('db'));
    const { res, next } = await exec(authorize('res', AccessType.READ), mockReq(plainUser));
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'An error occurred during authorization' }),
    );
    expect(next).not.toHaveBeenCalled();
  });
});

describe('authorizePrivilegedOrResource', () => {
  const mw = () => authorizePrivilegedOrResource('res', AccessType.WRITE);

  it('AC-23: authorizePrivilegedOrResource passes privileged roles', async () => {
    const anon = await exec(mw(), mockReq());
    expect(anon.res.status).toHaveBeenCalledWith(401);
    expect(anon.next).not.toHaveBeenCalled();

    const users = [
      { id: 'u1', orgRole: OrgRole.OWNER },
      { id: 'u1', orgRole: OrgRole.ADMIN },
      { id: 'u1', role: WorkspaceRole.OWNER },
      { id: 'u1', role: WorkspaceRole.ADMIN },
    ];
    for (const u of users) {
      const { res, next } = await exec(mw(), mockReq(u));
      expect(next).toHaveBeenCalledTimes(1);
      expect(res.status).not.toHaveBeenCalled();
    }
    expect(mockFindUnique).not.toHaveBeenCalled();
  });

  it('AC-24: authorizePrivilegedOrResource checks resource for others', async () => {
    mockFindUnique.mockResolvedValue({ id: 'r1' });
    mockHasAccess.mockResolvedValue(true);
    const granted = await exec(mw(), mockReq(plainUser));
    expect(granted.next).toHaveBeenCalledTimes(1);
    expect(mockHasAccess).toHaveBeenCalledWith('u1', 'r1', AccessType.WRITE);

    mockHasAccess.mockResolvedValue(false);
    const denied = await exec(mw(), mockReq(plainUser));
    expect(denied.res.status).toHaveBeenCalledWith(403);
    expect(denied.res.json).toHaveBeenCalledWith(expect.objectContaining({ error: 'Admin or owner access required' }));
    expect(denied.next).not.toHaveBeenCalled();

    mockFindUnique.mockResolvedValue(null);
    const missing = await exec(mw(), mockReq(plainUser));
    expect(missing.res.status).toHaveBeenCalledWith(403);
    expect(missing.res.json).toHaveBeenCalledWith(expect.objectContaining({ error: 'Admin or owner access required' }));
    expect(missing.next).not.toHaveBeenCalled();

    mockFindUnique.mockRejectedValue(new Error('db'));
    const failed = await exec(mw(), mockReq(plainUser));
    expect(failed.res.status).toHaveBeenCalledWith(500);
    expect(failed.next).not.toHaveBeenCalled();
  });
});
