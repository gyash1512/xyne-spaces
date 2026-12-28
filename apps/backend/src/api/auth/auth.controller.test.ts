const mockFindUnique = jest.fn();
const mockGetSelfDmId = jest.fn();
const mockConfig: any = {
  email: { clientId: 'gid', clientSecret: 'gsecret' },
  microsoft: { clientId: 'mid', clientSecret: 'msecret' },
  enableOrgCreation: true,
};

jest.mock('@xyne/shared', () => ({ AccessType: { READ: 'READ', WRITE: 'WRITE', ADMIN: 'ADMIN' } }));
jest.mock('@xyne/spec', () => ({ api: { auth: new Proxy({}, { get: (_t, k) => ({ name: k }) }), authV2: new Proxy({}, { get: (_t, k) => ({ name: k }) }) } }));
jest.mock('@/framework/api', () => ({
  controller: (contract: unknown, a: any, b?: any) => ({ contract, fn: typeof a === 'function' ? a : b }),
  ContractError: class ContractError extends Error {},
}));
jest.mock('@/controllers/authV2Controller', () => ({ AuthV2Controller: jest.fn() }));
jest.mock('@/controllers/emailAuthController', () => ({ EmailAuthController: jest.fn() }));
jest.mock('@/controllers/microsoftAuthController', () => ({ MicrosoftAuthController: jest.fn() }));
jest.mock('@/database/client', () => ({
  DatabaseClient: { getInstance: () => ({ workspace: { findUnique: mockFindUnique } }) },
}));
jest.mock('@/framework/dashboardAccess', () => ({
  orgCreationEnabled: jest.fn(() => 'org-creation'),
  resourceAccess: jest.fn(() => 'resource-access'),
}));
jest.mock('@/services/channelService', () => ({ channelService: { getSelfDmId: mockGetSelfDmId } }));
jest.mock('@/config/env', () => ({ config: mockConfig }));
jest.mock('@/utils/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

import { me, meV2, validate, validateV2, providers } from '@/api/auth/auth.controller';

const user: any = {
  id: 'u1',
  googleId: 'g1',
  email: 'a@b.c',
  name: 'Ann',
  workspaceId: 'w1',
  role: 'MEMBER',
  orgRole: 'ADMIN',
  memberId: 'm1',
  authProvider: 'GOOGLE',
  // extra fields that must not leak
  passwordHash: 'x',
  tokenExpiresAt: 1234,
};
const expectedUser = {
  id: 'u1',
  googleId: 'g1',
  email: 'a@b.c',
  name: 'Ann',
  workspaceId: 'w1',
  role: 'MEMBER',
  orgRole: 'ADMIN',
  memberId: 'm1',
  authProvider: 'GOOGLE',
};
const call = (c: any, input: any) => c.fn(input, {});

describe('auth.controller', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockConfig.email = { clientId: 'gid', clientSecret: 'gsecret' };
    mockConfig.microsoft = { clientId: 'mid', clientSecret: 'msecret' };
    mockConfig.enableOrgCreation = true;
  });

  test('AC-30: me and meV2 return the user fields', async () => {
    expect(await call(me, { user })).toEqual({ success: true, user: expectedUser });
    expect(await call(meV2, { user })).toEqual({ success: true, user: expectedUser });
    expect(Object.keys((await call(me, { user })).user).sort()).toEqual(Object.keys(expectedUser).sort());
  });

  test('AC-31: validate and validateV2 bodies', async () => {
    mockGetSelfDmId.mockResolvedValue('dm-1');
    mockFindUnique.mockResolvedValue({ landingChannelId: 'land-1' });
    expect(await call(validate, { user, cookies: {} })).toEqual({
      success: true,
      user: expectedUser,
      selfDmChannelId: 'dm-1',
      landingChannelId: 'land-1',
      accessTokenExpiresAt: 1234,
    });
    expect(mockGetSelfDmId).toHaveBeenCalledWith('u1');
    expect(mockFindUnique).toHaveBeenCalledWith({ where: { id: 'w1' }, select: { landingChannelId: true } });

    mockFindUnique.mockResolvedValue({ landingChannelId: null });
    const noLanding = await call(validate, { user: { ...user, tokenExpiresAt: undefined }, cookies: { pending_invitation_id: 'inv' } });
    expect(noLanding.landingChannelId).toBeNull();
    expect(noLanding.accessTokenExpiresAt).toBeNull();

    mockFindUnique.mockResolvedValue(null);
    expect((await call(validate, { user, cookies: {} })).landingChannelId).toBeNull();

    expect(await call(validateV2, { user })).toEqual({ success: true, user: expectedUser, accessTokenExpiresAt: 1234 });
    expect(await call(validateV2, { user: { ...user, tokenExpiresAt: undefined } })).toEqual({
      success: true,
      user: expectedUser,
      accessTokenExpiresAt: null,
    });
  });

  test('AC-32: providers reflects config', async () => {
    expect(await call(providers, {})).toEqual({ google: true, microsoft: true, email: true, orgCreationEnabled: true });
    mockConfig.email = { clientId: 'gid', clientSecret: '' };
    mockConfig.microsoft = { clientId: '', clientSecret: 'msecret' };
    mockConfig.enableOrgCreation = false;
    expect(await call(providers, {})).toEqual({ google: false, microsoft: false, email: true, orgCreationEnabled: false });
    mockConfig.email = { clientId: '', clientSecret: 'gsecret' };
    expect((await call(providers, {})).google).toBe(false);
  });

  test('AC-33: validate propagates service errors', async () => {
    const boom = new Error('dm lookup failed');
    mockGetSelfDmId.mockRejectedValue(boom);
    await expect(call(validate, { user, cookies: {} })).rejects.toBe(boom);

    const dbErr = new Error('db down');
    mockGetSelfDmId.mockResolvedValue('dm-1');
    mockFindUnique.mockRejectedValue(dbErr);
    await expect(call(validate, { user, cookies: {} })).rejects.toBe(dbErr);
  });
});
