jest.mock('@/config/env', () => ({ config: { ysweet: { serverToken: 'ys-token-1' } } }));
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
import { requireYSweetServerToken } from '@/middleware/ysweetServerAuth';

describe('ysweetServerAuth', () => {
  beforeEach(() => {
    (config as any).ysweet.serverToken = 'ys-token-1';
  });

  test('AC-15: Bearer token calls next', () => {
    const res = mockRes();
    const next = jest.fn();
    requireYSweetServerToken(mockReq({ authorization: 'Bearer ys-token-1' }), res, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(res.status).not.toHaveBeenCalled();
  });

  test('AC-16: missing, non-Bearer, wrong and unconfigured return 401', () => {
    const cases: Array<[string, Record<string, string>]> = [
      ['ys-token-1', {}],
      ['ys-token-1', { authorization: 'Basic ys-token-1' }],
      ['ys-token-1', { authorization: 'Bearer ys-token-2' }],
      ['ys-token-1', { authorization: 'Bearer short' }],
      ['', { authorization: 'Bearer ys-token-1' }],
    ];
    for (const [token, headers] of cases) {
      (config as any).ysweet.serverToken = token;
      const res = mockRes();
      const next = jest.fn();
      requireYSweetServerToken(mockReq(headers), res, next);
      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith({ error: 'Unauthorized' });
      expect(next).not.toHaveBeenCalled();
    }
  });
});
