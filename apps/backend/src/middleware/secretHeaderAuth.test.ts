import crypto from 'crypto';

jest.mock('@/utils/logger', () => {
  const logger: any = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };
  logger.child = () => logger;
  return { logger, loggerContext: { getStore: () => ({}), run: (_c: unknown, fn: () => void) => fn() } };
});

import { createSecretHeaderAuth } from './secretHeaderAuth';
import { logger } from '@/utils/logger';

const mockReq = (headers: Record<string, string> = {}): any => ({ headers, cookies: {}, method: 'GET', path: '/x' });
const mockRes = (): any => ({
  status: jest.fn().mockReturnThis(),
  json: jest.fn(),
  setHeader: jest.fn(),
  cookie: jest.fn(),
});
const build = (expectedSecret = 'topsecret') =>
  createSecretHeaderAuth({ header: 'x-test', expectedSecret, failureLogKey: 'test_failed' });

afterEach(() => jest.restoreAllMocks());

describe('createSecretHeaderAuth', () => {
  it('AC-17: matching secret calls next', () => {
    const res = mockRes();
    const next = jest.fn();
    build()(mockReq({ 'x-test': 'topsecret' }), res, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(res.status).not.toHaveBeenCalled();
  });

  it('AC-18: empty, missing, short or wrong secret gives 401', () => {
    const cases: Array<[string, Record<string, string>]> = [
      ['', { 'x-test': 'anything' }],
      ['topsecret', {}],
      ['topsecret', { 'x-test': 'short' }],
      ['topsecret', { 'x-test': 'topsecreX' }],
    ];
    for (const [secret, headers] of cases) {
      const res = mockRes();
      const next = jest.fn();
      build(secret)(mockReq(headers), res, next);
      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith({ error: 'Unauthorized' });
      expect(next).not.toHaveBeenCalled();
    }
  });

  it('AC-19: comparison failure is logged and gives 401', () => {
    const err = new Error('compare blew up');
    jest.spyOn(crypto, 'timingSafeEqual').mockImplementation(() => {
      throw err;
    });
    const res = mockRes();
    const next = jest.fn();
    build()(mockReq({ 'x-test': 'topsecret' }), res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ error: 'Unauthorized' });
    expect(next).not.toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalledWith('test_failed', { error: err });
  });
});
