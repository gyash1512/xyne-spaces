import { requirePermission, requireAllPermissions, requireAnyPermission } from '@/middleware/requirePermission';

jest.mock('@/utils/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

const MSG = 'App permissions have changed. Please re-install your app permissions to continue.';
const mockRes = (): any => {
  const res: any = { json: jest.fn(), setHeader: jest.fn(), cookie: jest.fn() };
  res.status = jest.fn().mockReturnValue(res);
  return res;
};
const mockReq = (auth?: any): any => ({ headers: {}, cookies: {}, method: 'GET', path: '/x', auth });

describe('requirePermission', () => {
  test('AC-23: requirePermission calls next when scope held', () => {
    const res = mockRes();
    const next = jest.fn();
    requirePermission('a:read')(mockReq({ permissions: ['a:read', 'b'] }), res, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(res.status).not.toHaveBeenCalled();
  });

  test('AC-24: requirePermission 403 when scope missing', () => {
    const res = mockRes();
    const next = jest.fn();
    requirePermission('a:write')(mockReq({ permissions: ['a:read'] }), res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith({ error: 'missing_permission', required: 'a:write', granted: ['a:read'] });
    expect(next).not.toHaveBeenCalled();
  });

  test('AC-25: no req.auth gives 403 with empty granted', () => {
    for (const auth of [undefined, { permissions: 'a:read' }]) {
      const res = mockRes();
      const next = jest.fn();
      requirePermission('a:read')(mockReq(auth), res, next);
      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.status).not.toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith({ error: 'missing_permission', required: 'a:read', granted: [] });
      expect(next).not.toHaveBeenCalled();
    }
  });

  test('AC-26: stale permissions add reason and message', () => {
    const res = mockRes();
    requirePermission('x')(mockReq({ permissions: [], permissionsStale: true }), res, jest.fn());
    expect(res.json).toHaveBeenCalledWith({
      error: 'missing_permission',
      required: 'x',
      granted: [],
      reason: 'permissions_stale',
      message: MSG,
    });
    const res2 = mockRes();
    requirePermission('x')(mockReq({ permissions: [], permissionsStale: false }), res2, jest.fn());
    const body = res2.json.mock.calls[0][0];
    expect(body).not.toHaveProperty('reason');
    expect(body).not.toHaveProperty('message');
  });

  test('AC-27: requireAllPermissions and requireAnyPermission branches', () => {
    let res = mockRes();
    let next = jest.fn();
    requireAllPermissions(['a', 'b'])(mockReq({ permissions: ['a', 'b', 'c'] }), res, next);
    expect(next).toHaveBeenCalledTimes(1);

    res = mockRes();
    next = jest.fn();
    requireAllPermissions(['a', 'b', 'c'])(mockReq({ permissions: ['a'] }), res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith({ error: 'missing_permission', required: ['b', 'c'], granted: ['a'] });
    expect(next).not.toHaveBeenCalled();

    res = mockRes();
    requireAllPermissions(['a', 'b'])(mockReq({ permissions: ['a'], permissionsStale: true }), res, jest.fn());
    expect(res.json).toHaveBeenCalledWith({
      error: 'missing_permission',
      required: ['b'],
      granted: ['a'],
      reason: 'permissions_stale',
      message: MSG,
    });

    res = mockRes();
    next = jest.fn();
    requireAnyPermission(['a', 'b'])(mockReq({ permissions: ['b'] }), res, next);
    expect(next).toHaveBeenCalledTimes(1);

    res = mockRes();
    next = jest.fn();
    requireAnyPermission(['a', 'b'])(mockReq({ permissions: ['z'] }), res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith({ error: 'missing_permission', required: ['a', 'b'], granted: ['z'] });
    expect(next).not.toHaveBeenCalled();

    res = mockRes();
    requireAnyPermission(['a', 'b'])(mockReq({ permissions: [], permissionsStale: true }), res, jest.fn());
    expect(res.json).toHaveBeenCalledWith({
      error: 'missing_permission',
      required: ['a', 'b'],
      granted: [],
      reason: 'permissions_stale',
      message: MSG,
    });
  });
});
