jest.mock('@/config/env', () => ({ config: { userDeactivationServiceSecret: 'deact-secret' } }));
jest.mock('@/utils/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

const mockRes = (): any => {
  const res: any = { json: jest.fn(), setHeader: jest.fn(), cookie: jest.fn() };
  res.status = jest.fn().mockReturnValue(res);
  return res;
};
const mockReq = (headers: Record<string, string> = {}): any => ({ headers, cookies: {}, method: 'POST', path: '/i' });

import { config } from '@/config/env';
import { userDeactivationAuth } from '@/middleware/userDeactivationAuth';

describe('userDeactivationAuth', () => {
  test('AC-6: userDeactivationAuth accepts only the configured secret', () => {
    const H = 'x-internal-service-secret';
    const res = mockRes();
    const next = jest.fn();
    userDeactivationAuth(mockReq({ [H]: 'deact-secret' }), res, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(res.status).not.toHaveBeenCalled();

    for (const headers of [{}, { [H]: 'wrong' }, { [H]: 'a-much-longer-wrong-secret' }]) {
      const r = mockRes();
      const n = jest.fn();
      userDeactivationAuth(mockReq(headers), r, n);
      expect(r.status).toHaveBeenCalledWith(401);
      expect(r.json).toHaveBeenCalledWith({ error: 'Unauthorized' });
      expect(n).not.toHaveBeenCalled();
    }

    // The secret is captured when the module loads: reload it with the secret unset.
    jest.isolateModules(() => {
      (config as any).userDeactivationServiceSecret = '';
      const { userDeactivationAuth: unset } = require('@/middleware/userDeactivationAuth');
      const r = mockRes();
      const n = jest.fn();
      unset(mockReq({ [H]: 'deact-secret' }), r, n);
      expect(r.status).toHaveBeenCalledWith(401);
      expect(n).not.toHaveBeenCalled();
    });
  });
});
