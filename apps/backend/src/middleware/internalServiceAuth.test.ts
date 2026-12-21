jest.mock('@/config/env', () => ({ config: { internalServiceSecret: 's3cret' } }));
jest.mock('@/utils/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

import { internalServiceAuth } from '@/middleware/internalServiceAuth';

const mockRes = (): any => {
  const res: any = { json: jest.fn(), setHeader: jest.fn(), cookie: jest.fn() };
  res.status = jest.fn().mockReturnValue(res);
  return res;
};
const mockReq = (headers: Record<string, string> = {}): any => ({ headers, cookies: {}, method: 'POST', path: '/i' });

describe('internalServiceAuth', () => {
  test('AC-28: correct secret calls next', () => {
    const res = mockRes();
    const next = jest.fn();
    internalServiceAuth(mockReq({ 'x-internal-service-secret': 's3cret' }), res, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(res.status).not.toHaveBeenCalled();
  });

  test('AC-29: missing or wrong secret returns 401', () => {
    for (const headers of [{}, { 'x-internal-service-secret': 'wrong!' }, { 'x-internal-service-secret': 'much-longer-wrong' }]) {
      const res = mockRes();
      const next = jest.fn();
      internalServiceAuth(mockReq(headers), res, next);
      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith({ error: 'Unauthorized' });
      expect(next).not.toHaveBeenCalled();
    }
  });

  test('AC-30: empty configured secret rejects everything', () => {
    jest.resetModules();
    jest.doMock('@/config/env', () => ({ config: { internalServiceSecret: '' } }));
    jest.doMock('@/utils/logger', () => ({
      logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
    }));
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { internalServiceAuth: emptyAuth } = require('@/middleware/internalServiceAuth');
    for (const headers of [{ 'x-internal-service-secret': '' }, { 'x-internal-service-secret': 'anything' }, {}]) {
      const res = mockRes();
      const next = jest.fn();
      emptyAuth(mockReq(headers), res, next);
      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith({ error: 'Unauthorized' });
      expect(next).not.toHaveBeenCalled();
    }
  });
});
