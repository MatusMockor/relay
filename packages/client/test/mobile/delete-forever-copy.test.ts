import { MailClientError, UserFacingError } from '@relay/client';
import { demoIds } from '@relay/client/demo';
import {
  DELETE_FOREVER_FAILED,
  DELETE_FOREVER_MESSAGE,
  DELETED_FOREVER,
  DELETED_PARTLY,
  DELETED_UNCONFIRMED,
  deletedForeverText,
  deleteForeverFailureOf,
} from '@relay/client/mobile';
import { DELETION_COPY, type ThreadDeletion } from '@relay/shared';
import { describe, expect, it } from 'vitest';

const deletion = (kept: number, unknown: number): ThreadDeletion => ({
  threadId: demoIds.thread('x-promo'),
  deleted: 1,
  kept,
  unknown,
  thread: null,
});

const engineError = (code: 'conflict' | 'provider_error', message: string) =>
  new MailClientError({ code, message });

describe('delete forever copy', () => {
  it('names the Trash and Spam messages and the copies that stay', () => {
    expect(DELETE_FOREVER_MESSAGE).toContain('v koši a v spame');
    expect(DELETE_FOREVER_MESSAGE).toContain('v Odoslaných, zostanú');
    expect(DELETE_FOREVER_MESSAGE).toContain('nie je možné vrátiť späť');
    expect(DELETE_FOREVER_MESSAGE).not.toMatch(/[\u2013\u2014]/);
  });

  it('reports what the server confirmed', () => {
    expect(deletedForeverText(deletion(0, 0))).toBe(DELETED_FOREVER);
    expect(deletedForeverText(deletion(1, 0))).toBe(DELETED_PARTLY);
    expect(deletedForeverText(deletion(1, 1))).toBe(DELETED_UNCONFIRMED);
  });

  it('shows the engine reasons and hides raw server text', () => {
    expect(deleteForeverFailureOf(engineError('conflict', DELETION_COPY.syncing))).toBe(
      DELETION_COPY.syncing,
    );
    expect(
      deleteForeverFailureOf(
        engineError('provider_error', `${DELETION_COPY.failed}: socket hang up`),
      ),
    ).toBe(DELETE_FOREVER_FAILED);
    expect(deleteForeverFailureOf(engineError('provider_error', 'ECONNRESET'))).toBe(
      `${DELETION_COPY.failed}. Komunikácia s poštovým serverom zlyhala.`,
    );
    expect(deleteForeverFailureOf(new UserFacingError('Akciu sa nepodarilo uložiť.'))).toBe(
      'Akciu sa nepodarilo uložiť.',
    );
    expect(deleteForeverFailureOf(new Error('boom'))).toBe(
      `${DELETION_COPY.failed}. Nastala neočakávaná chyba.`,
    );
  });
});
