jest.mock('@/config/env', () => ({ config: { transcriptionAgentApiKey: 'tkey' } }));
jest.mock('@/utils/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

import { config } from '@/config/env';
import { verifyTranscriptionAgent } from '@/middleware/transcriptionAgentAuth';

const mockRes = (): any => {
  const res: any = { json: jest.fn() };
  res.status = jest.fn().mockReturnValue(res);
  return res;
};
const mockReq = (headers: Record<string, any> = {}): any => ({ headers, method: 'POST', path: '/p' });

const run = (headers: Record<string, string>) => {
  const res = mockRes();
  const next = jest.fn();
  verifyTranscriptionAgent(mockReq(headers), res, next);
  return { res, next };
};

describe('transcriptionAgentAuth', () => {
  beforeEach(() => {
    (config as any).transcriptionAgentApiKey = 'tkey';
  });

  test('AC-7: config, missing and wrong key handling', () => {
    (config as any).transcriptionAgentApiKey = '';
    let r = run({ 'x-api-key': 'tkey' });
    expect(r.res.status).toHaveBeenCalledWith(500);
    expect(r.res.json).toHaveBeenCalledWith({ error: 'Server misconfiguration' });
    expect(r.next).not.toHaveBeenCalled();
    (config as any).transcriptionAgentApiKey = 'tkey';

    r = run({});
    expect(r.res.status).toHaveBeenCalledWith(401);
    expect(r.res.json).toHaveBeenCalledWith({ error: 'Missing API key' });

    for (const k of ['tkeX', 'a-much-longer-key']) {
      r = run({ 'x-api-key': k });
      expect(r.res.status).toHaveBeenCalledWith(401);
      expect(r.res.json).toHaveBeenCalledWith({ error: 'Invalid API key' });
      expect(r.next).not.toHaveBeenCalled();
    }

    r = run({ 'x-api-key': 'tkey' });
    expect(r.next).toHaveBeenCalledTimes(1);
    expect(r.res.status).not.toHaveBeenCalled();
  });
});
