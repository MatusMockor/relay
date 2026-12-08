import { MailClientError } from '@relay/client';
import type { ApiErrorCode } from '@relay/shared';
import { GOOGLE_SIGN_IN_CANCELLED } from '@relay/shared';
import { googleSignInProblem } from '../google/google-sign-in-problem';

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

  it('shows the message of any other error', () => {
    const notConfigured = 'Prihlásenie cez Google v tejto verzii aplikácie nie je nastavené.';

    expect(googleSignInProblem(failure('validation_failed', notConfigured))).toBe(notConfigured);
    expect(googleSignInProblem('broken')).toBe('Neznáma chyba');
  });
});
