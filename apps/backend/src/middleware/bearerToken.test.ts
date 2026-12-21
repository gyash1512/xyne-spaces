import jwt from 'jsonwebtoken';
import { bearerToken, isSessionJwt } from './bearerToken';

const reqWith = (authorization?: string): any => ({ headers: authorization === undefined ? {} : { authorization } });
const sign = (payload: any) => jwt.sign(payload, 'secret');

describe('bearerToken', () => {
  it('AC-15: bearerToken parses the Authorization header', () => {
    expect(bearerToken(reqWith('Bearer abc'))).toBe('abc');
    expect(bearerToken(reqWith('Bearer   abc  '))).toBe('abc');
    expect(bearerToken(reqWith())).toBeUndefined();
    expect(bearerToken(reqWith('Basic abc'))).toBeUndefined();
    expect(bearerToken(reqWith('Bearer '))).toBeUndefined();
  });

  it('AC-16: isSessionJwt checks issuer and audience', () => {
    expect(isSessionJwt(sign({ iss: 'xyne', aud: 'xyne-user' }))).toBe(true);
    expect(isSessionJwt(sign({ iss: 'xyne', aud: ['other', 'xyne-user'] }))).toBe(true);
    expect(isSessionJwt(sign({ iss: 'other', aud: 'xyne-user' }))).toBe(false);
    expect(isSessionJwt(sign({ iss: 'xyne', aud: 'other' }))).toBe(false);
    expect(isSessionJwt(sign({ iss: 'xyne', aud: ['other'] }))).toBe(false);
    expect(isSessionJwt(sign({ sub: 'x' }))).toBe(false);
    expect(isSessionJwt('garbage')).toBe(false);
    expect(isSessionJwt(jwt.sign('plain-string', 'secret'))).toBe(false);
  });
});
