import { GOOGLE_TEST_CLIENT_ID, GOOGLE_TEST_REDIRECT_URI } from '@relay/config/test-infra';
import { googleIosRedirectUri } from '@relay/shared/domain';
import { describe, expect, it } from 'vitest';
import {
  OAuthDeniedError,
  OAuthRedirectInvalidError,
  readGoogleRedirect,
} from '../src/core/google-redirect';

const REDIRECT_URI = GOOGLE_TEST_REDIRECT_URI;
const STATE = 'stav-123';

const read = (query: string, base = REDIRECT_URI): string =>
  readGoogleRedirect(`${base}${query}`, REDIRECT_URI, STATE);

const invalid = (query: string, base = REDIRECT_URI): unknown => {
  try {
    read(query, base);
    return null;
  } catch (error) {
    return error;
  }
};

describe('readGoogleRedirect', () => {
  it('uses the redirect URI of the shared Google test client', () => {
    expect(googleIosRedirectUri(GOOGLE_TEST_CLIENT_ID)).toBe(REDIRECT_URI);
  });

  it('reads the code for the expected state', () => {
    expect(read(`?code=kod-1&state=${STATE}`)).toBe('kod-1');
    expect(read(`?state=${STATE}&code=kod%2F2&scope=email`)).toBe('kod/2');
  });

  it('refuses a wrong, missing or duplicate state', () => {
    const queries = [
      '?code=kod-1&state=iny',
      '?code=kod-1',
      `?code=kod-1&state=${STATE}&state=${STATE}`,
    ];

    expect(queries.map((query) => invalid(query))).toEqual(
      queries.map(() => expect.any(OAuthRedirectInvalidError) as unknown),
    );
  });

  it('refuses malformed percent escapes and raw control characters', () => {
    const queries = [
      `?code=kod%2&state=${STATE}`,
      `?code=kod%zz1&state=${STATE}`,
      `?code=kod%FF&state=${STATE}`,
      `?code=kod%&state=${STATE}`,
      `?code=kod\t1&state=${STATE}`,
      `?code=kod\n1&state=${STATE}`,
      `?code=kod\u00001&state=${STATE}`,
      `?code=kod\u007f1&state=${STATE}`,
      `?code=kod-1&state=${STATE}%`,
    ];

    expect(queries.map((query) => invalid(query))).toEqual(
      queries.map(() => expect.any(OAuthRedirectInvalidError) as unknown),
    );
    expect(read(`?code=kod%20a%2Bb+c&state=${STATE}`)).toBe('kod a+b c');
  });

  it('refuses a duplicate code', () => {
    expect(invalid(`?code=kod-1&code=kod-2&state=${STATE}`)).toBeInstanceOf(
      OAuthRedirectInvalidError,
    );
  });

  it('refuses any duplicate query key', () => {
    expect(invalid(`?code=kod-1&state=${STATE}&scope=email&scope=email`)).toBeInstanceOf(
      OAuthRedirectInvalidError,
    );
    expect(invalid(`?code=kod-1&state=${STATE}&scope=email&authuser=0`)).toBeNull();
  });

  it('refuses code and error together', () => {
    expect(invalid(`?code=kod-1&error=access_denied&state=${STATE}`)).toBeInstanceOf(
      OAuthRedirectInvalidError,
    );
    expect(invalid(`?state=${STATE}`)).toBeInstanceOf(OAuthRedirectInvalidError);
    expect(invalid(`?code=&state=${STATE}`)).toBeInstanceOf(OAuthRedirectInvalidError);
  });

  it('reports a denied consent', () => {
    const error = invalid(`?error=access_denied&state=${STATE}`);

    expect(error).toBeInstanceOf(OAuthDeniedError);
    expect(error).toMatchObject({
      code: 'provider_error',
      message: 'Prístup k pošte v Google účte nebol povolený.',
    });
    expect(invalid(`?error=access_denied&state=iny`)).toBeInstanceOf(OAuthRedirectInvalidError);
  });

  it('refuses an authority, a fragment, another scheme or another path', () => {
    const query = `?code=kod-1&state=${STATE}`;
    const callbacks = [
      'com.googleusercontent.apps.000000000000-relaye2e://evil.example/oauth2redirect',
      'com.googleusercontent.apps.000000000000-relaye2e://user@/oauth2redirect',
      'com.googleusercontent.apps.000000000000-iny:/oauth2redirect',
      'https://relay.test/oauth2redirect',
      'com.googleusercontent.apps.000000000000-relaye2e:/oauth2redirect/iny',
      'com.googleusercontent.apps.000000000000-relaye2e:/iny',
      'nie je url',
      'com.googleusercontent.apps.000000000000-relaye2e:///oauth2redirect',
      'com.googleusercontent.apps.000000000000-relaye2e:/a/../oauth2redirect',
      'com.googleusercontent.apps.000000000000-relaye2e:/a/%2E%2E/oauth2redirect',
      'com.googleusercontent.apps.000000000000-relaye2e:/./oauth2redirect',
      'COM.googleusercontent.apps.000000000000-relaye2e:/oauth2redirect',
    ];

    expect(callbacks.map((base) => invalid(query, base))).toEqual(
      callbacks.map(() => expect.any(OAuthRedirectInvalidError) as unknown),
    );
    expect(invalid(`${query}#fragment`)).toBeInstanceOf(OAuthRedirectInvalidError);
    expect(invalid(`${query}#`)).toBeInstanceOf(OAuthRedirectInvalidError);
    expect(invalid(query)).toBeNull();
    expect(new OAuthRedirectInvalidError().message).toBe(
      'Prihlásenie cez Google sa nepodarilo overiť. Skús to znova.',
    );
  });
});
