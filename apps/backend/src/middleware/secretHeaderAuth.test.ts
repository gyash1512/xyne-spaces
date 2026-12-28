jest.mock('@/utils/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

const mockRes = (): any => {
  const res: any = { json: jest.fn(), setHeader: jest.fn(), cookie: jest.fn() };
  res.status = jest.fn().mockReturnValue(res);
  return res;
};
const mockReq = (headers: Record<string, string> = {}): any => ({ headers, cookies: {}, method: 'POST', path: '/i' });

import crypto from 'crypto';
import { logger } from '@/utils/logger';
import { createSecretHeaderAuth } from '@/middleware/secretHeaderAuth';

const build = (expectedSecret = 's3cret') =>
  createSecretHeaderAuth({ header: 'x-test', expectedSecret, failureLogKey: 'test_auth_failed' });

describe('secretHeaderAuth', () => {
  afterEach(() => jest.restoreAllMocks());

  test('AC-2: correct secret calls next', () => {
    const res = mockRes();
    const next = jest.fn();
    build()(mockReq({ 'x-test': 's3cret' }), res, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(res.status).not.toHaveBeenCalled();
  });

  test('AC-3: missing, same-length wrong and different-length wrong secret return 401', () => {
    for (const headers of [{}, { 'x-test': 'wrong!' }, { 'x-test': 'much-longer-wrong' }]) {
      const res = mockRes();
      const next = jest.fn();
      build()(mockReq(headers), res, next);
      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith({ error: 'Unauthorized' });
      expect(next).not.toHaveBeenCalled();
    }
  });

  test('AC-4: empty expected secret rejects all', () => {
    const res = mockRes();
    const next = jest.fn();
    build('')(mockReq({ 'x-test': 'anything' }), res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ error: 'Unauthorized' });
    expect(next).not.toHaveBeenCalled();
  });

  test('AC-5: comparison error logs and returns 401', () => {
    const boom = new Error('boom');
    jest.spyOn(crypto, 'timingSafeEqual').mockImplementation(() => {
      throw boom;
    });
    const res = mockRes();
    const next = jest.fn();
    build()(mockReq({ 'x-test': 's3cret' }), res, next);
    expect(logger.error).toHaveBeenCalledWith('test_auth_failed', { error: boom });
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ error: 'Unauthorized' });
    expect(next).not.toHaveBeenCalled();
  });
});
