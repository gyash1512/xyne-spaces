import jwt from 'jsonwebtoken';
import { bearerToken, isSessionJwt } from '@/middleware/bearerToken';

const req = (authorization?: string): any => ({ headers: authorization === undefined ? {} : { authorization } });

describe('bearerToken', () => {
  afterEach(() => jest.restoreAllMocks());

  test('AC-13: extracts token from valid Authorization header', () => {
    expect(bearerToken(req('Bearer abc'))).toBe('abc');
    expect(bearerToken(req('Bearer abc '))).toBe('abc');
  });

  test('AC-14: returns undefined for missing header', () => {
    expect(bearerToken({ headers: {} } as any)).toBeUndefined();
  });

  test('AC-15: returns undefined for malformed header', () => {
    for (const h of ['Basic x', 'bearer x', 'Bearer', 'Bearer ', 'Bearer    ']) {
      expect(bearerToken(req(h))).toBeUndefined();
    }
  });

  test('AC-16: isSessionJwt recognises session tokens', () => {
    const sign = (p: object) => jwt.sign(p, 'secret');
    expect(isSessionJwt(sign({ iss: 'xyne', aud: 'xyne-user' }))).toBe(true);
    expect(isSessionJwt(sign({ iss: 'xyne', aud: ['other', 'xyne-user'] }))).toBe(true);
    expect(isSessionJwt(sign({ iss: 'other', aud: 'xyne-user' }))).toBe(false);
    expect(isSessionJwt(sign({ iss: 'xyne', aud: 'other' }))).toBe(false);
    expect(isSessionJwt('garbage')).toBe(false);
    jest.spyOn(jwt, 'decode').mockImplementation(() => {
      throw new Error('boom');
    });
    expect(isSessionJwt('anything')).toBe(false);
  });
});
