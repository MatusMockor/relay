import type { ApiErrorCode } from '@relay/shared';
import { MailClientError, UserFacingError } from '../data/errors';

const COPY: Readonly<Record<ApiErrorCode, string>> = {
  validation_failed: 'Údaje nie sú platné.',
  unauthorized: 'Server odmietol prihlásenie. Skontroluj heslo k účtu.',
  forbidden: 'Server odmietol prístup k účtu.',
  not_found: 'Mail alebo účet sa už nenašiel.',
  conflict: 'Mail sa medzitým zmenil. Skús to znova.',
  rate_limited: 'Server je preťažený. Skús to o chvíľu.',
  provider_error: 'Komunikácia s poštovým serverom zlyhala.',
  not_implemented: 'Táto akcia zatiaľ nie je dostupná.',
  internal: 'Nastala neočakávaná chyba.',
};

export const errorCopyOf = (error: unknown): string => {
  if (error instanceof UserFacingError) {
    return error.message;
  }
  if (error instanceof MailClientError) {
    return COPY[error.code];
  }
  return COPY.internal;
};
