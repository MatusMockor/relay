import { toApiError } from '@relay/local-runtime/ipc';
import type { ApiErrorBody } from '@relay/shared/api';
import type { FromCore } from '../protocol/from-core';

export const CORE_NOT_BOOTED: ApiErrorBody = {
  code: 'internal',
  message: 'Jadro aplikácie sa nepodarilo spustiť.',
};

export const CORE_CLOSING: ApiErrorBody = {
  code: 'internal',
  message: 'Jadro aplikácie sa vypína.',
};

export const REPLY_UNDELIVERABLE: ApiErrorBody = {
  code: 'internal',
  message: 'Odpoveď jadra aplikácie sa nepodarilo doručiť.',
};

export const MALFORMED_RESULT: ApiErrorBody = {
  code: 'internal',
  message: 'Jadro aplikácie vrátilo neplatnú odpoveď.',
};

export const bootFailed = (error: unknown): FromCore => ({
  type: 'boot.failed',
  error: toApiError(error),
});
