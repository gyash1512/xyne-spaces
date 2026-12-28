jest.mock('@/utils/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

import crypto from 'crypto';
import { logger } from '@/utils/logger';
import { createSecretHeaderAuth } from '@/middleware/secretHeaderAuth';

const mockRes = (): any => {
  const res: any = { json: jest.fn() };
  res.status = jest.fn().mockReturnValue(res);
  return res;
};
const mockReq = (headers: Record<string, any> = {}): any => ({ headers, method: 'POST', path: '/p' });

const make = (expectedSecret = 's3cret') =>
  createSecretHeaderAuth({ header: 'x-h', expectedSecret, failureLogKey: 'fail_key' });

describe('secretHeaderAuth', () => {
  afterEach(() => jest.restoreAllMocks());

  test('AC-1: calls next on matching secret', () => {
    const res = mockRes();
    const next = jest.fn();
    make()(mockReq({ 'x-h': 's3cret' }), res, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(res.status).not.toHaveBeenCalled();
  });

  test('AC-2: empty secret and missing header return 401', () => {
    for (const [secret, headers] of [['', { 'x-h': 'anything' }], ['s3cret', {}]] as const) {
      const res = mockRes();
      const next = jest.fn();
      make(secret)(mockReq(headers), res, next);
      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith({ error: 'Unauthorized' });
      expect(next).not.toHaveBeenCalled();
    }
  });

  test('AC-3: wrong and different-length secrets return 401', () => {
    for (const v of ['s3creX', 'much-longer-secret']) {
      const res = mockRes();
      const next = jest.fn();
      make()(mockReq({ 'x-h': v }), res, next);
      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith({ error: 'Unauthorized' });
      expect(next).not.toHaveBeenCalled();
    }
  });

  test('AC-4: logs and returns 401 when comparison throws', () => {
    const err = new Error('boom');
    jest.spyOn(crypto, 'timingSafeEqual').mockImplementation(() => {
      throw err;
    });
    const res = mockRes();
    const next = jest.fn();
    make()(mockReq({ 'x-h': 's3cret' }), res, next);
    expect(logger.error).toHaveBeenCalledWith('fail_key', { error: err });
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ error: 'Unauthorized' });
    expect(next).not.toHaveBeenCalled();
  });
});
