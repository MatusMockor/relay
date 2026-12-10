import { MAX_EXPUNGE_TARGETS, ProviderError, ValidationError } from '@relay/engine';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { verifyTargets } from '../../src/imap/expunge-identities';
import { identitiesByUid } from '../../src/imap/identity-rows';
import { searchAmong } from '../../src/imap/scoped-search';
import { ExpungeHarness } from '../support/expunge-harness';

const target = (uid: number) => ({ uid, messageId: `<${String(uid)}@relay.test>`, emailId: null });

describe('expunge request validation', () => {
  let harness: ExpungeHarness;

  beforeEach(async () => {
    harness = await ExpungeHarness.create();
  });

  afterEach(async () => {
    await harness.dispose();
  });

  it('rejects duplicate, pending or out-of-range UIDs and oversized batches without a command', async () => {
    const provider = harness.provider();
    const oversized = Array.from({ length: MAX_EXPUNGE_TARGETS + 1 }, (_, index) =>
      target(index + 1),
    );

    for (const targets of [[target(3), target(3)], [target(0)], [target(2 ** 32)], oversized]) {
      await expect(provider.expunge('INBOX', { uidValidity: 1, targets })).rejects.toBeInstanceOf(
        ValidationError,
      );
    }
    await expect(
      provider.expunge('INBOX', { uidValidity: 0, targets: [target(1)] }),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(harness.commands).toEqual([]);
  });

  it('returns an empty result for no targets without connecting', async () => {
    const result = await harness.provider().expunge('INBOX', { uidValidity: 1, targets: [] });

    expect(result).toEqual({ expunged: [], absent: [], mismatched: [], remaining: [] });
    expect(harness.commands).toEqual([]);
  });
});

describe('expunge response validation', () => {
  it('rejects a search answer with UIDs outside the requested set', async () => {
    const client = { search: () => Promise.resolve([1, 99]) };

    await expect(searchAmong(client, [1, 2])).rejects.toBeInstanceOf(ProviderError);
  });

  it('rejects a search answer with a malformed UID', async () => {
    const client = { search: () => Promise.resolve([0]) };

    await expect(searchAmong(client, [1])).rejects.toBeInstanceOf(ProviderError);
  });

  it('rejects conflicting identity rows for one UID and merges partial ones', () => {
    const requested = new Set([1]);
    const first = { uid: 1, envelope: { messageId: '<a@relay.test>' } };

    expect(() =>
      identitiesByUid([first, { uid: 1, envelope: { messageId: '<b@relay.test>' } }], requested),
    ).toThrow(ProviderError);
    expect(identitiesByUid([first, { uid: 1 }], requested).get(1)).toEqual({
      emailId: null,
      messageId: '<a@relay.test>',
    });
  });

  it('rejects an identity row for a UID that was not asked for', async () => {
    const client = { fetchAll: () => Promise.resolve([{ uid: 7, seq: 1 }]) };

    await expect(verifyTargets(client, [target(1)], [1])).rejects.toBeInstanceOf(ProviderError);
  });
});
