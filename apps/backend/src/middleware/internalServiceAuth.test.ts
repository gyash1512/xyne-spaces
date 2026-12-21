jest.mock('@/utils/logger', () => {
  const logger: any = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };
  logger.child = () => logger;
  return { logger, loggerContext: { getStore: () => ({}), run: (_c: unknown, fn: () => void) => fn() } };
});

const mockReq = (headers: Record<string, string> = {}): any => ({ headers, cookies: {}, method: 'GET', path: '/x' });
const mockRes = (): any => ({
  status: jest.fn().mockReturnThis(),
  json: jest.fn(),
  setHeader: jest.fn(),
  cookie: jest.fn(),
});

const loadWithSecret = (secret: string) => {
  let mw: any;
  jest.resetModules();
  jest.doMock('@/config/env', () => ({ config: { env: 'test', session: { expiryDays: 7 }, internalServiceSecret: secret } }));
  jest.isolateModules(() => {
    mw = require('./internalServiceAuth').internalServiceAuth;
  });
  return mw as (req: any, res: any, next: any) => void;
};

const call = (mw: any, headers: Record<string, string>) => {
  const res = mockRes();
  const next = jest.fn();
  mw(mockReq(headers), res, next);
  return { res, next };
};

describe('internalServiceAuth', () => {
  it('AC-20: internalServiceAuth accepts only the configured secret', () => {
    const mw = loadWithSecret('s3cret');
    const ok = call(mw, { 'x-internal-service-secret': 's3cret' });
    expect(ok.next).toHaveBeenCalledTimes(1);
    expect(ok.res.status).not.toHaveBeenCalled();

    for (const headers of [{}, { 'x-internal-service-secret': 'wrong!' }]) {
      const r = call(mw, headers);
      expect(r.res.status).toHaveBeenCalledWith(401);
      expect(r.res.json).toHaveBeenCalledWith({ error: 'Unauthorized' });
      expect(r.next).not.toHaveBeenCalled();
    }

    const empty = loadWithSecret('');
    for (const headers of [{}, { 'x-internal-service-secret': '' }, { 'x-internal-service-secret': 's3cret' }]) {
      const r = call(empty, headers);
      expect(r.res.status).toHaveBeenCalledWith(401);
      expect(r.res.json).toHaveBeenCalledWith({ error: 'Unauthorized' });
      expect(r.next).not.toHaveBeenCalled();
    }
  });
});
