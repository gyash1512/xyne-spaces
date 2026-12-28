jest.mock('@/config/env', () => ({ config: { transcriptionAgentApiKey: 'tr-key-123' } }));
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
import { verifyTranscriptionAgent } from '@/middleware/transcriptionAgentAuth';

describe('transcriptionAgentAuth', () => {
  beforeEach(() => {
    (config as any).transcriptionAgentApiKey = 'tr-key-123';
  });

  test('AC-12: correct key calls next', () => {
    const res = mockRes();
    const next = jest.fn();
    verifyTranscriptionAgent(mockReq({ 'x-api-key': 'tr-key-123' }), res, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(res.status).not.toHaveBeenCalled();
  });

  test('AC-13: unconfigured key returns 500', () => {
    (config as any).transcriptionAgentApiKey = '';
    const res = mockRes();
    const next = jest.fn();
    verifyTranscriptionAgent(mockReq({ 'x-api-key': 'tr-key-123' }), res, next);
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ error: 'Server misconfiguration' });
    expect(next).not.toHaveBeenCalled();
  });

  test('AC-14: missing and wrong keys return 401', () => {
    const cases: Array<[Record<string, string>, string]> = [
      [{}, 'Missing API key'],
      [{ 'x-api-key': 'tr-key-124' }, 'Invalid API key'],
      [{ 'x-api-key': 'nope' }, 'Invalid API key'],
    ];
    for (const [headers, error] of cases) {
      const res = mockRes();
      const next = jest.fn();
      verifyTranscriptionAgent(mockReq(headers), res, next);
      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith({ error });
      expect(next).not.toHaveBeenCalled();
    }
  });
});
