jest.mock('@xyne/shared', () => ({
  AccessType: { READ: 'READ', WRITE: 'WRITE', ADMIN: 'ADMIN' },
  OrgRole: { OWNER: 'OWNER', ADMIN: 'ADMIN', MEMBER: 'MEMBER' },
  WorkspaceRole: { OWNER: 'OWNER', ADMIN: 'ADMIN', MEMBER: 'MEMBER' },
  UserStatus: { ACTIVE: 'ACTIVE', INACTIVE: 'INACTIVE' },
}));
import { AccessType, OrgRole, WorkspaceRole } from '@xyne/shared';
import { authorize, authorizePrivilegedOrResource } from '@/middleware/authorize';
import { repositories } from '../database/repositories/index';

const mockFindUnique = jest.fn();
jest.mock('../database/client', () => ({
  DatabaseClient: { getInstance: () => ({ resource: { findUnique: (...a: any[]) => mockFindUnique(...a) } }) },
}));
jest.mock('../database/repositories/index', () => ({
  repositories: { resourceAccess: { hasAccess: jest.fn() } },
}));
jest.mock('../utils/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

const hasAccess = repositories.resourceAccess.hasAccess as jest.Mock;
const mockRes = (): any => {
  const res: any = { json: jest.fn(), setHeader: jest.fn(), cookie: jest.fn() };
  res.status = jest.fn().mockReturnValue(res);
  return res;
};
const mockReq = (user?: any): any => ({ headers: {}, cookies: {}, method: 'GET', path: '/x', user });
const DENIED = { error: 'Forbidden', message: 'You do not have the required permissions to access this resource' };
const ADMIN_DENIED = {
  error: 'Admin or owner access required',
  message: 'This endpoint requires administrator or owner privileges',
};
const SERVER_ERR = { error: 'Internal Server Error', message: 'An error occurred during authorization' };

beforeEach(() => {
  mockFindUnique.mockReset();
  hasAccess.mockReset();
});

describe('authorize', () => {
  test('AC-17: authorize returns 401 without a user', async () => {
    const res = mockRes();
    const next = jest.fn();
    await authorize('res', AccessType.READ)(mockReq(), res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      error: 'Authentication required',
      message: 'Please authenticate to access this resource',
    });
    expect(mockFindUnique).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  });

  test('AC-18: authorize calls next for an allowed user', async () => {
    mockFindUnique.mockResolvedValue({ id: 'r1' });
    hasAccess.mockResolvedValue(true);
    const res = mockRes();
    const next = jest.fn();
    await authorize('res', AccessType.WRITE)(mockReq({ id: 'u1' }), res, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(hasAccess).toHaveBeenCalledWith('u1', 'r1', AccessType.WRITE);
    expect(res.status).not.toHaveBeenCalled();
  });

  test('AC-19: authorize returns 403 for a denied user', async () => {
    for (const group of [true, false]) {
      mockFindUnique.mockResolvedValue({ id: 'r1' });
      hasAccess.mockResolvedValue(false);
      const res = mockRes();
      const next = jest.fn();
      await authorize('res', AccessType.READ, group)(mockReq({ id: 'u1' }), res, next);
      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.json).toHaveBeenCalledWith(DENIED);
      expect(next).not.toHaveBeenCalled();
    }
  });

  test('AC-20: unknown resource gives 403, errors give 500', async () => {
    mockFindUnique.mockResolvedValue(null);
    let res = mockRes();
    let next = jest.fn();
    await authorize('res', AccessType.READ)(mockReq({ id: 'u1' }), res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith({
      error: 'Forbidden',
      message: 'Resource not configured for access control.',
    });
    expect(next).not.toHaveBeenCalled();

    mockFindUnique.mockRejectedValue(new Error('db down'));
    res = mockRes();
    next = jest.fn();
    await authorize('res', AccessType.READ)(mockReq({ id: 'u1' }), res, next);
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith(SERVER_ERR);
    expect(next).not.toHaveBeenCalled();
  });
});

describe('authorizePrivilegedOrResource', () => {
  test('AC-21: authorizePrivilegedOrResource passes privileged roles, 401 without user', async () => {
    const users = [
      { id: 'u', orgRole: OrgRole.OWNER },
      { id: 'u', orgRole: OrgRole.ADMIN },
      { id: 'u', role: WorkspaceRole.OWNER },
      { id: 'u', role: WorkspaceRole.ADMIN },
    ];
    for (const user of users) {
      const res = mockRes();
      const next = jest.fn();
      await authorizePrivilegedOrResource('res', AccessType.READ)(mockReq(user), res, next);
      expect(next).toHaveBeenCalledTimes(1);
      expect(res.status).not.toHaveBeenCalled();
    }
    expect(mockFindUnique).not.toHaveBeenCalled();

    const res = mockRes();
    const next = jest.fn();
    await authorizePrivilegedOrResource('res', AccessType.READ)(mockReq(), res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  test('AC-22: authorizePrivilegedOrResource resource path', async () => {
    const user = { id: 'u1' };
    mockFindUnique.mockResolvedValue({ id: 'r1' });
    hasAccess.mockResolvedValue(true);
    let res = mockRes();
    let next = jest.fn();
    await authorizePrivilegedOrResource('res', AccessType.READ)(mockReq(user), res, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(hasAccess).toHaveBeenCalledWith('u1', 'r1', AccessType.READ);

    hasAccess.mockResolvedValue(false);
    res = mockRes();
    next = jest.fn();
    await authorizePrivilegedOrResource('res', AccessType.READ)(mockReq(user), res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith(ADMIN_DENIED);
    expect(next).not.toHaveBeenCalled();

    mockFindUnique.mockResolvedValue(null);
    res = mockRes();
    next = jest.fn();
    await authorizePrivilegedOrResource('res', AccessType.READ)(mockReq(user), res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith(ADMIN_DENIED);
    expect(next).not.toHaveBeenCalled();

    mockFindUnique.mockRejectedValue(new Error('boom'));
    res = mockRes();
    next = jest.fn();
    await authorizePrivilegedOrResource('res', AccessType.READ)(mockReq(user), res, next);
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith(SERVER_ERR);
    expect(next).not.toHaveBeenCalled();
  });
});
