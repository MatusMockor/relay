import { MailClientError } from '@relay/client';
import type { ApiErrorCode } from '@relay/shared';
import { GOOGLE_ACCOUNT_MISMATCH, GOOGLE_SIGN_IN_CANCELLED } from '@relay/shared';
import { googleReloginProblem, googleSignInProblem } from '../google/google-sign-in-problem';

const failure = (code: ApiErrorCode, message: string): MailClientError =>
  new MailClientError({ code, message });

describe('googleSignInProblem', () => {
  it('shows nothing for a cancelled sign-in', () => {
    expect(googleSignInProblem(failure('provider_error', GOOGLE_SIGN_IN_CANCELLED))).toBeNull();
  });

  it('names an account that is already added', () => {
    expect(googleSignInProblem(failure('conflict', 'Account already exists'))).toBe(
      'Tento účet už máš pridaný.',
    );
  });

  it('asks to check the connection when the token request fails', () => {
    expect(
      googleSignInProblem(failure('provider_error', 'Google token request failed: ENETUNREACH')),
    ).toBe('Prihlásenie cez Google sa nepodarilo dokončiť. Skontroluj pripojenie a skús to znova.');
  });

  it('names a token failure, a missing refresh token and a deadline in Slovak', () => {
    const failed = 'Prihlásenie cez Google sa nepodarilo dokončiť. Skús to znova.';

    expect(
      [
        failure('provider_error', 'Google did not return a refresh token'),
        failure('provider_error', 'Google token endpoint returned an invalid response'),
        failure('internal', 'Unexpected internal error'),
        failure('validation_failed', 'Google token request is not allowed'),
      ].map(googleSignInProblem),
    ).toEqual([failed, failed, failed, failed]);
    expect(googleSignInProblem(failure('internal', 'Platform call oauth.token timed out'))).toBe(
      'Prihlásenie cez Google sa nepodarilo dokončiť. Skontroluj pripojenie a skús to znova.',
    );
    expect(googleSignInProblem(failure('internal', 'Platform call oauth.browse timed out'))).toBe(
      'Prihlásenie cez Google trvalo príliš dlho. Skús to znova.',
    );
  });

  it('asks to sign in with Google again when Gmail refuses the token', () => {
    const error = failure(
      'provider_error',
      'Could not connect to jana@gmail.com: IMAP: AUTHENTICATIONFAILED Invalid credentials',
    );

    expect(googleSignInProblem(error)).toBe(
      'Gmail neprijal prihlásenie cez Google. Skús sa prihlásiť znova.',
    );
  });

  it('classifies a mail server connection failure', () => {
    const error = failure(
      'provider_error',
      'Could not connect to jana@gmail.com: connect ECONNREFUSED imap.gmail.com:993',
    );

    expect(googleSignInProblem(error)).toBe(
      'Server imap.gmail.com je nedostupný. Skontroluj adresu a port.',
    );
  });

  it('falls back to a Gmail connection message', () => {
    expect(googleSignInProblem(failure('provider_error', 'Could not connect to Gmail'))).toBe(
      'Pripojenie ku Gmailu zlyhalo.',
    );
  });

  it('shows the Slovak sign-in messages and hides any other text', () => {
    const shown = [
      'Prihlásenie cez Google v tejto verzii aplikácie nie je nastavené.',
      'Prístup k pošte v Google účte nebol povolený.',
      'Prihlásenie cez Google sa nepodarilo overiť. Skús to znova.',
      'Google nepotvrdil, ktorý účet si použil. Skús to znova.',
    ];

    expect(
      shown.map((message) => googleSignInProblem(failure('validation_failed', message))),
    ).toEqual(shown);
    expect(googleSignInProblem('broken')).toBe(
      'Prihlásenie cez Google sa nepodarilo dokončiť. Skús to znova.',
    );
  });

  it('names the expected account when another Google account signs in again', () => {
    const mismatch = failure('validation_failed', GOOGLE_ACCOUNT_MISMATCH);

    expect(googleReloginProblem(mismatch, 'jana@gmail.com')).toBe(
      'Prihlásil si sa iným Google účtom. Prihlás sa účtom jana@gmail.com.',
    );
    expect(
      googleReloginProblem(
        failure('validation_failed', 'Google nepotvrdil, ktorý účet si použil. Skús to znova.'),
        'jana@gmail.com',
      ),
    ).toBe('Google nepotvrdil, ktorý účet si použil. Skús to znova.');
  });
});
