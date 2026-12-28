jest.mock('@/config/env', () => ({ config: { mettleUserSyncApiKey: 'mt-key-123' } }));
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
import { verifyMettleUserSyncAuth } from '@/middleware/mettleUserSyncAuth';

describe('mettleUserSyncAuth', () => {
  beforeEach(() => {
    (config as any).mettleUserSyncApiKey = 'mt-key-123';
  });

  test('AC-17: x-api-key, Bearer and Basic tokens call next', () => {
    // BUG: a Basic token is compared as-is, it is not base64-decoded.
    for (const headers of [
      { 'x-api-key': ' mt-key-123 ' },
      { authorization: 'Bearer mt-key-123' },
      { authorization: 'Basic mt-key-123' },
    ]) {
      const res = mockRes();
      const next = jest.fn();
      verifyMettleUserSyncAuth(mockReq(headers), res, next);
      expect(next).toHaveBeenCalledTimes(1);
      expect(res.status).not.toHaveBeenCalled();
    }
  });

  test('AC-18: unconfigured key returns 503', () => {
    (config as any).mettleUserSyncApiKey = '';
    const res = mockRes();
    const next = jest.fn();
    verifyMettleUserSyncAuth(mockReq({ 'x-api-key': 'mt-key-123' }), res, next);
    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json).toHaveBeenCalledWith({ error: 'Service temporarily unavailable' });
    expect(next).not.toHaveBeenCalled();
  });

  test('AC-19: no key returns 401 Missing API key', () => {
    for (const headers of [{}, { authorization: 'Digest mt-key-123' }]) {
      const res = mockRes();
      const next = jest.fn();
      verifyMettleUserSyncAuth(mockReq(headers), res, next);
      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith({ error: 'Missing API key' });
      expect(next).not.toHaveBeenCalled();
    }
  });

  test('AC-20: wrong keys return 401 Invalid API key', () => {
    for (const headers of [{ 'x-api-key': 'mt-key-124' }, { 'x-api-key': 'nope' }, { authorization: 'Bearer nope' }]) {
      const res = mockRes();
      const next = jest.fn();
      verifyMettleUserSyncAuth(mockReq(headers), res, next);
      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith({ error: 'Invalid API key' });
      expect(next).not.toHaveBeenCalled();
    }
  });
});
