import type { MailProvider } from '@relay/engine';
import { afterEach, describe, expect, it } from 'vitest';
import { FetchBudgetExceededError, ReceiveCapExceededError } from '../../src';
import {
  type OverReturningOptions,
  startOverReturningImapServer,
} from '../support/over-returning-imap-server';
import {
  type PartDownloadOptions,
  startPartDownloadImapServer,
} from '../support/part-download-imap-server';
import { recordingSink } from '../support/recording-sink';
import { rejectionOf } from '../support/rejection';
import { MOBILE_LIKE_LIMITS } from '../support/scripted-limits';
import { scriptedProvider } from '../support/scripted-provider';

const CHUNK = 65_536;
const DECODED_CHUNK = (CHUNK / 4) * 3;
const PART = { uidValidity: 1, section: '2', maxBytes: 25_000_000 };
const READ = { uidValidity: 1, maxBytes: 4_000_000 };

type Read = (provider: MailProvider) => Promise<unknown>;

const SINGLE_READS: readonly (readonly [string, OverReturningOptions, Read])[] = [
  [
    'attachment metadata',
    { messages: 1, literalBytes: 200, ignorePartial: false },
    (provider) => provider.fetchAttachmentParts('INBOX', 1, { uidValidity: 1 }),
  ],
  [
    'body text',
    { messages: 1, literalBytes: 200, ignorePartial: false },
    (provider) => provider.fetchBodyText('INBOX', 1, READ),
  ],
  [
    'calendar parts',
    { messages: 1, literalBytes: 200, ignorePartial: false, structure: 'calendar' },
    (provider) => provider.fetchCalendarParts('INBOX', 1),
  ],
];

describe('single-message IMAP reads against a server that floods rows', () => {
  const cleanups: (() => Promise<void>)[] = [];

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  const startParts = async (options: PartDownloadOptions) => {
    const server = await startPartDownloadImapServer(options);
    const provider = scriptedProvider(server.port, MOBILE_LIKE_LIMITS);
    cleanups.push(
      () => server.close(),
      () => provider.close(),
    );
    return provider;
  };

  const startScripted = async (options: OverReturningOptions) => {
    const server = await startOverReturningImapServer(options);
    const provider = scriptedProvider(server.port, MOBILE_LIKE_LIMITS);
    cleanups.push(
      () => server.close(),
      () => provider.close(),
    );
    return provider;
  };

  it('refuses an attachment chunk read whose rows exceed its budget', async () => {
    const provider = await startParts({ sectionBytes: 4 * CHUNK, repeatRows: 50 });
    const sink = recordingSink();

    const rejection = await rejectionOf(provider.readAttachmentPart('INBOX', 1, PART, sink.sink));

    expect(rejection).toBeInstanceOf(FetchBudgetExceededError);
  });

  it('keeps the matching row when another UID arrives first', async () => {
    const provider = await startParts({ sectionBytes: 2 * CHUNK + 4, strayRows: 1 });
    const sink = recordingSink();

    const result = await provider.readAttachmentPart('INBOX', 1, PART, sink.sink);

    expect(result).toEqual({ kind: 'read', bytes: 2 * DECODED_CHUNK + 3 });
  });

  it('reads an attachment while the server pushes flag updates for other UIDs', async () => {
    const provider = await startParts({ sectionBytes: 2 * CHUNK + 4, strayRows: 20 });
    const sink = recordingSink();

    const result = await provider.readAttachmentPart('INBOX', 1, PART, sink.sink);

    expect(result).toEqual({ kind: 'read', bytes: 2 * DECODED_CHUNK + 3 });
    expect(sink.received()).toBe(2 * DECODED_CHUNK + 3);
  });

  it('fails a read when the server pushes more than 1 000 rows for other UIDs', async () => {
    const provider = await startParts({ sectionBytes: 2 * CHUNK + 4, strayRows: 1_001 });
    const sink = recordingSink();

    const rejection = await rejectionOf(provider.readAttachmentPart('INBOX', 1, PART, sink.sink));

    expect(rejection).toBeInstanceOf(ReceiveCapExceededError);
    expect(sink.received()).toBe(0);
  });

  it('fails a read when rows for other UIDs exceed 1 MiB in total', async () => {
    const provider = await startParts({
      sectionBytes: 2 * CHUNK + 4,
      strayRows: 200,
      strayPadding: 10_000,
    });
    const sink = recordingSink();

    const rejection = await rejectionOf(provider.readAttachmentPart('INBOX', 1, PART, sink.sink));

    expect(rejection).toBeInstanceOf(ReceiveCapExceededError);
  });

  it.each(SINGLE_READS)(
    'reads %s while the server pushes a row for another UID',
    async (_name, options, read) => {
      const provider = await startScripted({ ...options, strayRowUid: 7 });

      expect(await rejectionOf(read(provider))).not.toBeInstanceOf(Error);
    },
  );

  it('reads an attachment whose server repeats each row once', async () => {
    const provider = await startParts({ sectionBytes: 2 * CHUNK + 4, repeatRows: 2 });
    const sink = recordingSink();

    const result = await provider.readAttachmentPart('INBOX', 1, PART, sink.sink);

    expect(result).toEqual({ kind: 'read', bytes: 2 * DECODED_CHUNK + 3 });
    expect(sink.received()).toBe(2 * DECODED_CHUNK + 3);
  });

  it.each(SINGLE_READS)('refuses a %s read flooded with rows', async (_name, options, read) => {
    const provider = await startScripted({ ...options, repeatRows: 40 });

    expect(await rejectionOf(read(provider))).toBeInstanceOf(FetchBudgetExceededError);
  });

  it.each(SINGLE_READS)('reads %s once when each row comes twice', async (_name, options, read) => {
    const provider = await startScripted({ ...options, repeatRows: 2 });

    expect(await rejectionOf(read(provider))).not.toBeInstanceOf(Error);
  });
});
