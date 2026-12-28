jest.mock('@/config/env', () => ({ config: { userDeactivationServiceSecret: '' } }));
jest.mock('@/utils/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));


const mockRes = (): any => {
  const res: any = { json: jest.fn() };
  res.status = jest.fn().mockReturnValue(res);
  return res;
};
const mockReq = (headers: Record<string, any> = {}): any => ({ headers, method: 'POST', path: '/p' });

const load = (secret: string): any => {
  let mod: any;
  jest.isolateModules(() => {
    const { config } = require('@/config/env');
    config.userDeactivationServiceSecret = secret;
    mod = require('@/middleware/userDeactivationAuth');
  });
  return mod.userDeactivationAuth;
};
const run = (auth: any, headers: Record<string, string>) => {
  const res = mockRes();
  const next = jest.fn();
  auth(mockReq(headers), res, next);
  return { res, next };
};

describe('userDeactivationAuth', () => {
  test('AC-10: dedicated secret enforced', () => {
    const auth = load('deact-secret');
    let r = run(auth, { 'x-internal-service-secret': 'deact-secret' });
    expect(r.next).toHaveBeenCalledTimes(1);
    expect(r.res.status).not.toHaveBeenCalled();

    for (const headers of [{}, { 'x-internal-service-secret': 'wrong-secret!' }, { 'x-internal-service-secret': 'x' }]) {
      r = run(auth, headers);
      expect(r.res.status).toHaveBeenCalledWith(401);
      expect(r.res.json).toHaveBeenCalledWith({ error: 'Unauthorized' });
      expect(r.next).not.toHaveBeenCalled();
    }

    const unset = load('');
    r = run(unset, { 'x-internal-service-secret': 'deact-secret' });
    expect(r.res.status).toHaveBeenCalledWith(401);
    expect(r.res.json).toHaveBeenCalledWith({ error: 'Unauthorized' });
    expect(r.next).not.toHaveBeenCalled();
  });
});
