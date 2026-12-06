import { MailClientError, UserFacingError } from '@relay/client';
import { errorCopyOf } from '@relay/client/mobile';
import { describe, expect, it } from 'vitest';

describe('errorCopyOf', () => {
  it('maps a provider refusal to Slovak copy instead of its raw message', () => {
    const error = new MailClientError({
      code: 'provider_error',
      message: 'Sending failed: SMTP 535 authentication failed',
    });

    expect(errorCopyOf(error)).toBe('Poštový server požiadavku odmietol.');
  });

  it('maps a refused login to a password hint', () => {
    expect(errorCopyOf(new MailClientError({ code: 'unauthorized', message: 'AUTH' }))).toBe(
      'Server odmietol prihlásenie. Skontroluj heslo k účtu.',
    );
  });

  it('keeps a message written for the user', () => {
    expect(errorCopyOf(new UserFacingError('Účet odosielateľa už neexistuje'))).toBe(
      'Účet odosielateľa už neexistuje',
    );
  });

  it('hides an internal error message', () => {
    expect(errorCopyOf(new Error('The core did not report ready within 5000 ms'))).toBe(
      'Nastala neočakávaná chyba.',
    );
  });
});
