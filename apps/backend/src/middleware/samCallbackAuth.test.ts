jest.mock('@/config/env', () => ({ config: { sam: { apiKey: 'samkey' } } }));
jest.mock('@/utils/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

import { config } from '@/config/env';
import { verifySamCallback } from '@/middleware/samCallbackAuth';

const mockRes = (): any => {
  const res: any = { json: jest.fn() };
  res.status = jest.fn().mockReturnValue(res);
  return res;
};
const mockReq = (headers: Record<string, any> = {}): any => ({ headers, method: 'POST', path: '/p' });

const run = (headers: Record<string, string>) => {
  const res = mockRes();
  const next = jest.fn();
  verifySamCallback(mockReq(headers), res, next);
  return { res, next };
};

describe('samCallbackAuth', () => {
  beforeEach(() => {
    (config as any).sam.apiKey = 'samkey';
  });

  test('AC-5: 503 and 401 pre-check rejections', () => {
    (config as any).sam.apiKey = '';
    let r = run({ authorization: 'Basic samkey' });
    expect(r.res.status).toHaveBeenCalledWith(503);
    expect(r.res.json).toHaveBeenCalledWith({ error: 'Service temporarily unavailable' });
    expect(r.next).not.toHaveBeenCalled();
    (config as any).sam.apiKey = 'samkey';

    r = run({});
    expect(r.res.status).toHaveBeenCalledWith(401);
    expect(r.res.json).toHaveBeenCalledWith({ error: 'Missing Authorization header' });

    for (const h of ['Bearer samkey', 'Basic', 'Basic a b']) {
      r = run({ authorization: h });
      expect(r.res.status).toHaveBeenCalledWith(401);
      expect(r.res.json).toHaveBeenCalledWith({ error: 'Invalid authorization scheme' });
      expect(r.next).not.toHaveBeenCalled();
    }

    r = run({ authorization: 'Basic ' });
    expect(r.res.status).toHaveBeenCalledWith(401);
    expect(r.res.json).toHaveBeenCalledWith({ error: 'Missing API key' });
    expect(r.next).not.toHaveBeenCalled();
  });

  test('AC-6: wrong key rejected, right key passes', () => {
    for (const h of ['Basic samkeX', 'Basic much-longer-key']) {
      const r = run({ authorization: h });
      expect(r.res.status).toHaveBeenCalledWith(401);
      expect(r.res.json).toHaveBeenCalledWith({ error: 'Invalid API key' });
      expect(r.next).not.toHaveBeenCalled();
    }
    for (const h of ['Basic samkey', 'basic samkey']) {
      const r = run({ authorization: h });
      expect(r.next).toHaveBeenCalledTimes(1);
      expect(r.res.status).not.toHaveBeenCalled();
    }
  });
});
