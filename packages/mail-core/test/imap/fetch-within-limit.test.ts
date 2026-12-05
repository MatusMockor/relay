import {
  fetchedUid,
  type LimitedFetch,
  type RemoteSelection,
  type SourceFetchLimit,
} from '@relay/engine';
import type { FetchMessageObject } from 'imapflow';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { composeMime, limitedSource } from '../../src';
import { collect } from '../support/collect';
import { createProviderHarness, type ProviderHarness } from '../support/provider-harness';
import { rawMail } from '../support/raw-mail';

const LIMIT: SourceFetchLimit = { maxSourceBytes: 1_000_000, maxBatchBytes: 4_000_000 };

const withAttachment = async (to: string): Promise<Uint8Array> => {
  const { raw } = await composeMime({
    from: { name: 'Peter', email: 'peter@partner.test' },
    to: [{ name: null, email: to }],
    cc: [],
    bcc: [],
    subject: 'Veľká príloha',
    text: 'Posielam katalóg.',
    html: null,
    inReplyTo: null,
    references: [],
    attachments: [
      {
        filename: 'katalog.pdf',
        contentType: 'application/pdf',
        content: new Uint8Array(3_000_000).fill(7),
      },
    ],
  });
  return new Uint8Array(raw);
};

const kinds = (items: readonly LimitedFetch[]) =>
  items.map((item) => [fetchedUid(item), item.kind]);

describe('ImapMailProvider.fetchWithinLimit against GreenMail', () => {
  let harness: ProviderHarness;

  beforeEach(async () => {
    harness = await createProviderHarness();
    const to = harness.user.email;
    await harness.provider.append('INBOX', rawMail({ to, subject: 'Prvá' }), {});
    await harness.provider.append('INBOX', await withAttachment(to), {});
    await harness.provider.append('INBOX', rawMail({ to, subject: 'Tretia' }), {});
    await harness.provider.append('INBOX', rawMail({ to, subject: 'Štvrtá' }), {});
  });

  afterEach(async () => {
    await harness.dispose();
  });

  const read = (selection: RemoteSelection) =>
    collect(harness.provider.fetchWithinLimit('INBOX', selection, LIMIT));

  it('yields small messages as full sources and a large one as its summary', async () => {
    const status = await harness.provider.status('INBOX');

    const items = await read({ kind: 'uids', uidValidity: status.uidValidity, uids: [4, 2, 1, 3] });

    expect(kinds(items)).toEqual([
      [1, 'source'],
      [2, 'summary'],
      [3, 'source'],
      [4, 'source'],
    ]);
    items.forEach((item) => {
      if (item.kind === 'source') {
        expect(item.message.source.byteLength).toBe(item.message.size);
      }
    });
    const summary = items.find((item) => item.kind === 'summary');
    expect(summary?.kind === 'summary' ? summary.summary.attachments : []).toEqual([
      expect.objectContaining({ filename: 'katalog.pdf', contentType: 'application/pdf' }),
    ]);
    const attachment = summary?.kind === 'summary' ? summary.summary.attachments[0] : undefined;
    expect(attachment?.size).toBeGreaterThan(2_900_000);
  });

  it('yields the same kinds for a since selection', async () => {
    const items = await read({ kind: 'since', cursor: null });

    expect(kinds(items)).toEqual([
      [1, 'source'],
      [2, 'summary'],
      [3, 'source'],
      [4, 'source'],
    ]);
  });
});

describe('limitedSource', () => {
  it('demotes a message whose source exceeds the cap despite a small size', () => {
    const fetched: FetchMessageObject = {
      seq: 1,
      uid: 7,
      size: 10,
      flags: new Set<string>(),
      source: Buffer.alloc(LIMIT.maxSourceBytes + 1, 'x'),
    };
    const reading = { labels: false, utf8: false };

    expect(limitedSource('INBOX', fetched, reading, LIMIT.maxSourceBytes)).toEqual({
      kind: 'summary',
      uid: 7,
    });
    expect(
      limitedSource(
        'INBOX',
        { ...fetched, source: Buffer.alloc(LIMIT.maxSourceBytes, 'x') },
        reading,
        LIMIT.maxSourceBytes,
      ),
    ).toMatchObject({ kind: 'source', message: { uid: 7 } });
  });
});
