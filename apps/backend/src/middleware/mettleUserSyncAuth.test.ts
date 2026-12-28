jest.mock('@/config/env', () => ({ config: { mettleUserSyncApiKey: 'mkey' } }));
jest.mock('@/utils/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

import { config } from '@/config/env';
import { verifyMettleUserSyncAuth } from '@/middleware/mettleUserSyncAuth';

const mockRes = (): any => {
  const res: any = { json: jest.fn() };
  res.status = jest.fn().mockReturnValue(res);
  return res;
};
const mockReq = (headers: Record<string, any> = {}): any => ({ headers, method: 'POST', path: '/p' });

const run = (headers: Record<string, string>) => {
  const res = mockRes();
  const next = jest.fn();
  verifyMettleUserSyncAuth(mockReq(headers), res, next);
  return { res, next };
};

describe('mettleUserSyncAuth', () => {
  beforeEach(() => {
    (config as any).mettleUserSyncApiKey = 'mkey';
  });

  test('AC-11: 503 when unset, 401 when no key', () => {
    (config as any).mettleUserSyncApiKey = '';
    let r = run({ 'x-api-key': 'mkey' });
    expect(r.res.status).toHaveBeenCalledWith(503);
    expect(r.res.json).toHaveBeenCalledWith({ error: 'Service temporarily unavailable' });
    expect(r.next).not.toHaveBeenCalled();
    (config as any).mettleUserSyncApiKey = 'mkey';

    for (const headers of [{}, { authorization: 'Digest mkey' }, { authorization: 'Bearer' }]) {
      r = run(headers);
      expect(r.res.status).toHaveBeenCalledWith(401);
      expect(r.res.json).toHaveBeenCalledWith({ error: 'Missing API key' });
      expect(r.next).not.toHaveBeenCalled();
    }
  });

  test('AC-12: key sources and wrong key', () => {
    for (const headers of [
      { 'x-api-key': '  mkey  ' },
      { authorization: 'Bearer mkey' },
      { authorization: 'Basic mkey' },
    ]) {
      const r = run(headers);
      expect(r.next).toHaveBeenCalledTimes(1);
      expect(r.res.status).not.toHaveBeenCalled();
    }
    for (const k of ['mkeX', 'a-much-longer-key']) {
      const r = run({ 'x-api-key': k });
      expect(r.res.status).toHaveBeenCalledWith(401);
      expect(r.res.json).toHaveBeenCalledWith({ error: 'Invalid API key' });
      expect(r.next).not.toHaveBeenCalled();
    }
  });
});
