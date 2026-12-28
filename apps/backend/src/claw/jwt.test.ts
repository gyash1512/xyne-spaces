import crypto from 'crypto';

const mockConfig: any = { xyneClaw: { delegationPrivateKey: '', delegationKeyId: 'kid-1' } };
jest.mock('@/config/env', () => ({ config: mockConfig }));
jest.mock('@/utils/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

type Jwt = typeof import('@/claw/jwt');

const ec = () => crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const pemOf = (key: crypto.KeyObject) => key.export({ type: 'pkcs8', format: 'pem' }).toString();
const NOW = 1_700_000_000;
const OPTS = (jwt: Jwt) => ({ issuer: jwt.SPACES_ISSUER, audience: jwt.CLAW_AUTH_AUDIENCE, maxLifetimeSeconds: 600 });
const claims = (over: Record<string, unknown> = {}) => ({
  iss: 'xyne-spaces',
  aud: 'xyne-claw-auth',
  iat: NOW,
  exp: NOW + 300,
  sub: 'u1',
  ...over,
});

/** Load a fresh jwt module (the signer is cached by PEM) with the given key config. */
function load(pem: string, kid = 'kid-1'): Jwt {
  mockConfig.xyneClaw.delegationPrivateKey = pem;
  mockConfig.xyneClaw.delegationKeyId = kid;
  let mod!: Jwt;
  jest.isolateModules(() => {
    mod = require('@/claw/jwt');
  });
  return mod;
}

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');

describe('claw/jwt', () => {
  let pair: crypto.KeyPairKeyObjectResult;
  let jwt: Jwt;

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(NOW * 1000);
    pair = ec();
    jwt = load(pemOf(pair.privateKey));
  });
  afterEach(() => jest.useRealTimers());

  test('AC-24: sign then verify round trip', () => {
    expect(jwt.spacesCanSign()).toBe(true);
    const token = jwt.signSpacesJwt(claims(), 'claw-event+jwt')!;
    expect(typeof token).toBe('string');
    const result = jwt.verifyEs256(token, jwt.spacesPublicKey, { ...OPTS(jwt), typ: 'claw-event+jwt' });
    expect(result).toEqual({
      header: { alg: 'ES256', typ: 'claw-event+jwt', kid: 'kid-1' },
      payload: claims(),
    });
    const defaultTyp = jwt.signSpacesJwt(claims())!;
    const decoded = jwt.verifyEs256(defaultTyp, jwt.spacesPublicKey, OPTS(jwt)) as any;
    expect(decoded.header.typ).toBe('JWT');
  });

  test('AC-25: missing or invalid key disables signing', () => {
    const rsa = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
    for (const pem of ['', 'garbage', pemOf(rsa.privateKey)]) {
      const mod = load(pem, '');
      expect(mod.signSpacesJwt(claims())).toBeUndefined();
      expect(mod.spacesCanSign()).toBe(false);
      expect(mod.spacesPublicKey('spaces-1')).toBeUndefined();
      expect(mod.spacesKeyId()).toBe('spaces-1');
    }
    expect(load(pemOf(pair.privateKey), 'custom').spacesKeyId()).toBe('custom');
  });

  test('AC-25: escaped newlines in the PEM are accepted', () => {
    const mod = load(pemOf(pair.privateKey).trim().replace(/\n/g, '\\n'));
    expect(mod.spacesCanSign()).toBe(true);
  });

  test('AC-26: expired token returns expired', () => {
    const token = jwt.signSpacesJwt(claims({ iat: NOW - 400, exp: NOW - 100 }))!;
    expect(jwt.verifyEs256(token, jwt.spacesPublicKey, OPTS(jwt))).toBe('expired');
    // within the default 30s tolerance it is still accepted
    const fresh = jwt.signSpacesJwt(claims({ iat: NOW - 300, exp: NOW - 10 }))!;
    expect(typeof jwt.verifyEs256(fresh, jwt.spacesPublicKey, OPTS(jwt))).toBe('object');
    // a token valid now expires once the clock moves past exp + tolerance
    const ok = jwt.signSpacesJwt(claims())!;
    expect(typeof jwt.verifyEs256(ok, jwt.spacesPublicKey, OPTS(jwt))).toBe('object');
    jest.setSystemTime((NOW + 400) * 1000);
    expect(jwt.verifyEs256(ok, jwt.spacesPublicKey, OPTS(jwt))).toBe('expired');
  });

  test('AC-27: tampered token and malformed token', () => {
    const token = jwt.signSpacesJwt(claims())!;
    const [h, p, s] = token.split('.');
    const badPayload = `${h}.${b64(claims({ sub: 'attacker' }))}.${s}`;
    expect(jwt.verifyEs256(badPayload, jwt.spacesPublicKey, OPTS(jwt))).toBe('bad-signature');
    const sig = Buffer.from(s, 'base64url');
    sig[0] ^= 0xff;
    expect(jwt.verifyEs256(`${h}.${p}.${sig.toString('base64url')}`, jwt.spacesPublicKey, OPTS(jwt))).toBe('bad-signature');

    for (const bad of [`${h}.${p}`, `${h}.${p}.`, 'a.b.c.d', '', '..', 'not.json.here']) {
      expect(jwt.verifyEs256(bad, jwt.spacesPublicKey, OPTS(jwt))).toBe('malformed');
    }
    expect(jwt.verifyEs256(undefined as any, jwt.spacesPublicKey, OPTS(jwt))).toBe('malformed');
    const none = `${b64({ alg: 'none', typ: 'JWT', kid: 'kid-1' })}.${p}.${s}`;
    expect(jwt.verifyEs256(none, jwt.spacesPublicKey, OPTS(jwt))).toBe('malformed');
    const hs = `${b64({ alg: 'HS256', typ: 'JWT', kid: 'kid-1' })}.${p}.${s}`;
    expect(jwt.verifyEs256(hs, jwt.spacesPublicKey, OPTS(jwt))).toBe('malformed');
  });

  test('AC-28: wrong key, audience, issuer, typ and kid', () => {
    const token = jwt.signSpacesJwt(claims(), 'claw-event+jwt')!;
    const other = ec().publicKey;
    const typOpts = { ...OPTS(jwt), typ: 'claw-event+jwt' };
    expect(jwt.verifyEs256(token, () => other, typOpts)).toBe('bad-signature');
    expect(jwt.verifyEs256(token, jwt.spacesPublicKey, { ...typOpts, audience: 'someone-else' })).toBe('bad-claims');
    expect(jwt.verifyEs256(token, jwt.spacesPublicKey, { ...typOpts, issuer: 'someone-else' })).toBe('bad-claims');
    expect(jwt.verifyEs256(token, jwt.spacesPublicKey, { ...typOpts, typ: 'other+jwt' })).toBe('bad-claims');
    expect(jwt.verifyEs256(token, () => undefined, typOpts)).toBe('unknown-key');
    expect(jwt.verifyEs256(token, (kid) => (kid === 'nope' ? pair.publicKey : undefined), typOpts)).toBe('unknown-key');

    // an array audience that includes the expected one is fine; missing iat/exp is not
    const arr = jwt.signSpacesJwt(claims({ aud: ['x', 'xyne-claw-auth'] }))!;
    expect(typeof jwt.verifyEs256(arr, jwt.spacesPublicKey, OPTS(jwt))).toBe('object');
    const noExp = jwt.signSpacesJwt({ iss: 'xyne-spaces', aud: 'xyne-claw-auth', iat: NOW })!;
    expect(jwt.verifyEs256(noExp, jwt.spacesPublicKey, OPTS(jwt))).toBe('bad-claims');
    // an iat in the future beyond the tolerance
    const future = jwt.signSpacesJwt(claims({ iat: NOW + 120, exp: NOW + 200 }))!;
    expect(jwt.verifyEs256(future, jwt.spacesPublicKey, OPTS(jwt))).toBe('bad-claims');
  });

  test('AC-29: lifetime too long', () => {
    const long = jwt.signSpacesJwt(claims({ exp: NOW + 601 }))!;
    expect(jwt.verifyEs256(long, jwt.spacesPublicKey, OPTS(jwt))).toBe('lifetime-too-long');
    const edge = jwt.signSpacesJwt(claims({ exp: NOW + 600 }))!;
    expect(typeof jwt.verifyEs256(edge, jwt.spacesPublicKey, OPTS(jwt))).toBe('object');
  });
});
