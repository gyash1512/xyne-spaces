jest.mock('@/config/env', () => ({ config: { internalS2sKey: 's2skey' } }));

import { config } from '@/config/env';
import { keysMatch, validateS2SKey } from '@/middleware/validateS2SKey';

const mockRes = (): any => {
  const res: any = { json: jest.fn() };
  res.status = jest.fn().mockReturnValue(res);
  return res;
};
const mockReq = (headers: Record<string, any> = {}): any => ({ headers, method: 'POST', path: '/p' });

const run = (headers: Record<string, any>) => {
  const res = mockRes();
  const next = jest.fn();
  validateS2SKey(mockReq(headers), res, next);
  return { res, next };
};

describe('validateS2SKey', () => {
  beforeEach(() => {
    (config as any).internalS2sKey = 's2skey';
  });

  test('AC-16: keysMatch compares exactly', () => {
    expect(keysMatch('abc', 'abc')).toBe(true);
    expect(keysMatch('abc', 'abd')).toBe(false);
    expect(keysMatch('abc', 'abcd')).toBe(false);
  });

  test('AC-17: validateS2SKey rejects and accepts', () => {
    (config as any).internalS2sKey = '';
    let r = run({ 'x-s2s-key': 's2skey' });
    expect(r.res.status).toHaveBeenCalledWith(401);
    expect(r.res.json).toHaveBeenCalledWith({ error: 'Invalid or missing S2S key' });
    expect(r.next).not.toHaveBeenCalled();
    (config as any).internalS2sKey = 's2skey';

    for (const headers of [{}, { 'x-s2s-key': ['s2skey'] }, { 'x-s2s-key': 'wrong' }]) {
      r = run(headers);
      expect(r.res.status).toHaveBeenCalledWith(401);
      expect(r.res.json).toHaveBeenCalledWith({ error: 'Invalid or missing S2S key' });
      expect(r.next).not.toHaveBeenCalled();
    }

    r = run({ 'x-s2s-key': 's2skey' });
    expect(r.next).toHaveBeenCalledTimes(1);
    expect(r.res.status).not.toHaveBeenCalled();
  });
});
