jest.mock('@/framework/api', () => ({
  ContractError: class ContractError extends Error {
    constructor(
      readonly status: number,
      readonly body: Record<string, unknown>,
    ) {
      super(String(body.error));
    }
  },
}));
jest.mock('@/config/env', () => ({ config: { apiSupportCsatApiKey: 'ckey' } }));
jest.mock('@/utils/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

import { config } from '@/config/env';
import { ContractError } from '@/framework/api';
import { apiSupportCsatKey } from '@/middleware/apiSupportCsatAuth';

const call = (headers: Record<string, any>) =>
  (apiSupportCsatKey() as any)({ headers, route: { path: '/csat', method: 'post' } });

describe('apiSupportCsatAuth', () => {
  beforeEach(() => {
    (config as any).apiSupportCsatApiKey = 'ckey';
  });

  test('AC-14: unset key and missing header throw', async () => {
    (config as any).apiSupportCsatApiKey = '';
    const e1 = await call({ 'x-api-key': 'ckey' }).catch((e: any) => e);
    expect(e1).toBeInstanceOf(ContractError);
    expect(e1.status).toBe(500);
    expect(e1.body).toEqual({ error: 'Server misconfiguration' });

    (config as any).apiSupportCsatApiKey = 'ckey';
    const e2 = await call({}).catch((e: any) => e);
    expect(e2).toBeInstanceOf(ContractError);
    expect(e2.status).toBe(401);
    expect(e2.body).toEqual({ error: 'Missing API key' });
  });

  test('AC-15: wrong key throws, right key resolves', async () => {
    for (const k of ['ckeX', 'a-much-longer-key']) {
      const e = await call({ 'x-api-key': k }).catch((x: any) => x);
      expect(e).toBeInstanceOf(ContractError);
      expect(e.status).toBe(401);
      expect(e.body).toEqual({ error: 'Invalid API key' });
    }
    await expect(call({ 'x-api-key': 'ckey' })).resolves.toBeUndefined();
    await expect(call({ 'x-api-key': ['ckey', 'other'] })).resolves.toBeUndefined();
  });
});
