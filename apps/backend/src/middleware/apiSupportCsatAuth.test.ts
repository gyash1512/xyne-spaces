jest.mock('@/config/env', () => ({ config: { apiSupportCsatApiKey: 'csat-key-1' } }));
jest.mock('@/utils/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

const mockRes = (): any => {
  const res: any = { json: jest.fn(), setHeader: jest.fn(), cookie: jest.fn() };
  res.status = jest.fn().mockReturnValue(res);
  return res;
};
const mockReq = (headers: Record<string, string> = {}): any => ({ headers, cookies: {}, method: 'POST', path: '/i' });

jest.mock('@/framework/api', () => ({
  ContractError: class ContractError extends Error {
    constructor(readonly status: number, readonly body: Record<string, unknown>) {
      super(String(body.error));
      this.name = 'ContractError';
    }
  },
}));
import { config } from '@/config/env';
import { ContractError } from '@/framework/api';
import { apiSupportCsatKey } from '@/middleware/apiSupportCsatAuth';

const route: any = { path: '/csat', method: 'POST' };
const run = (headers: Record<string, any>) => (apiSupportCsatKey() as any)({ headers, route });

describe('apiSupportCsatAuth', () => {
  beforeEach(() => {
    (config as any).apiSupportCsatApiKey = 'csat-key-1';
  });

  test('AC-21: correct key resolves', async () => {
    await expect(run({ 'x-api-key': 'csat-key-1' })).resolves.toBeUndefined();
    await expect(run({ 'x-api-key': ['csat-key-1', 'other'] })).resolves.toBeUndefined();
  });

  test('AC-22: unconfigured key throws ContractError 500', async () => {
    (config as any).apiSupportCsatApiKey = '';
    const err = await run({ 'x-api-key': 'csat-key-1' }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ContractError);
    expect(err.status).toBe(500);
    expect(err.body).toEqual({ error: 'Server misconfiguration' });
  });

  test('AC-23: missing and wrong keys throw ContractError 401', async () => {
    const cases: Array<[Record<string, any>, string]> = [
      [{}, 'Missing API key'],
      [{ 'x-api-key': 'csat-key-2' }, 'Invalid API key'],
      [{ 'x-api-key': 'nope' }, 'Invalid API key'],
    ];
    for (const [headers, message] of cases) {
      const err = await run(headers).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(ContractError);
      expect(err.status).toBe(401);
      expect(err.body).toEqual({ error: message });
    }
  });
});
