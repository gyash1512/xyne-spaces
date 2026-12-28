jest.mock('@/config/env', () => ({ config: { ysweet: { serverToken: 'ytoken' } } }));
jest.mock('@/utils/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

import crypto from 'crypto';
import { config } from '@/config/env';
import { logger } from '@/utils/logger';
import { requireYSweetServerToken } from '@/middleware/ysweetServerAuth';

const mockRes = (): any => {
  const res: any = { json: jest.fn() };
  res.status = jest.fn().mockReturnValue(res);
  return res;
};
const mockReq = (headers: Record<string, any> = {}): any => ({ headers, method: 'POST', path: '/p' });

const run = (headers: Record<string, string>) => {
  const res = mockRes();
  const next = jest.fn();
  requireYSweetServerToken(mockReq(headers), res, next);
  return { res, next };
};

describe('ysweetServerAuth', () => {
  beforeEach(() => {
    (config as any).ysweet.serverToken = 'ytoken';
  });
  afterEach(() => jest.restoreAllMocks());

  test('AC-8: rejects bad bearer tokens, accepts good', () => {
    (config as any).ysweet.serverToken = '';
    let r = run({ authorization: 'Bearer ytoken' });
    expect(r.res.status).toHaveBeenCalledWith(401);
    expect(r.res.json).toHaveBeenCalledWith({ error: 'Unauthorized' });
    expect(r.next).not.toHaveBeenCalled();
    (config as any).ysweet.serverToken = 'ytoken';

    for (const headers of [
      {},
      { authorization: 'ytoken' },
      { authorization: 'Basic ytoken' },
      { authorization: 'Bearer ytokeX' },
      { authorization: 'Bearer much-longer-token' },
    ]) {
      r = run(headers);
      expect(r.res.status).toHaveBeenCalledWith(401);
      expect(r.res.json).toHaveBeenCalledWith({ error: 'Unauthorized' });
      expect(r.next).not.toHaveBeenCalled();
    }

    r = run({ authorization: 'Bearer ytoken' });
    expect(r.next).toHaveBeenCalledTimes(1);
    expect(r.res.status).not.toHaveBeenCalled();
  });

  test('AC-9: logs and 401 when comparison throws', () => {
    const err = new Error('boom');
    jest.spyOn(crypto, 'timingSafeEqual').mockImplementation(() => {
      throw err;
    });
    const r = run({ authorization: 'Bearer ytoken' });
    expect(logger.error).toHaveBeenCalledWith('ysweet_server_auth_failed', { error: err });
    expect(r.res.status).toHaveBeenCalledWith(401);
    expect(r.res.json).toHaveBeenCalledWith({ error: 'Unauthorized' });
    expect(r.next).not.toHaveBeenCalled();
  });
});
