jest.mock('@/config/env', () => ({ config: { sam: { apiKey: 'sam-key-123' } } }));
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
import { verifySamCallback } from '@/middleware/samCallbackAuth';

describe('samCallbackAuth', () => {
  beforeEach(() => {
    (config as any).sam.apiKey = 'sam-key-123';
  });

  test('AC-9: valid credential calls next', () => {
    const res = mockRes();
    const next = jest.fn();
    verifySamCallback(mockReq({ authorization: 'Basic sam-key-123' }), res, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(res.status).not.toHaveBeenCalled();
  });

  test('AC-10: unconfigured key returns 503', () => {
    (config as any).sam.apiKey = '';
    const res = mockRes();
    const next = jest.fn();
    verifySamCallback(mockReq({ authorization: 'Basic sam-key-123' }), res, next);
    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json).toHaveBeenCalledWith({ error: 'Service temporarily unavailable' });
    expect(next).not.toHaveBeenCalled();
  });

  test('AC-11: missing header, bad scheme, missing key and wrong keys return 401', () => {
    const cases: Array<[Record<string, string>, string]> = [
      [{}, 'Missing Authorization header'],
      [{ authorization: 'Digest sam-key-123' }, 'Invalid authorization scheme'],
      [{ authorization: 'Basic' }, 'Invalid authorization scheme'],
      [{ authorization: 'Basic  ' }, 'Invalid authorization scheme'],
      [{ authorization: 'Basic sam-key-124' }, 'Invalid API key'],
      [{ authorization: 'Basic short' }, 'Invalid API key'],
    ];
    for (const [headers, error] of cases) {
      const res = mockRes();
      const next = jest.fn();
      verifySamCallback(mockReq(headers), res, next);
      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith({ error });
      expect(next).not.toHaveBeenCalled();
    }
  });
});
