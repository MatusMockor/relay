import { MailClientError, UserFacingError } from '@relay/client';
import { errorCopyOf } from '@relay/client/mobile';
import { describe, expect, it } from 'vitest';

describe('errorCopyOf', () => {
  it('describes any provider failure neutrally instead of its raw message', () => {
    const error = new MailClientError({
      code: 'provider_error',
      message: 'Sending failed: SMTP 535 authentication failed',
    });

    expect(errorCopyOf(error)).toBe('Komunikácia s poštovým serverom zlyhala.');
    expect(
      errorCopyOf(
        new MailClientError({
          code: 'provider_error',
          message: 'No credentials stored for account jana@firma.sk',
        }),
      ),
    ).toBe('Komunikácia s poštovým serverom zlyhala.');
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
