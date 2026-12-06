import type { MailProvider } from '@relay/engine';
import { afterEach, describe, expect, it } from 'vitest';
import { ReceiveCapExceededError } from '../../src';
import { startOverReturningImapServer } from '../support/over-returning-imap-server';
import {
  type PartDownloadImapServer,
  type PartDownloadOptions,
  startPartDownloadImapServer,
} from '../support/part-download-imap-server';
import { recordingSink } from '../support/recording-sink';
import { rejectionOf } from '../support/rejection';
import { MOBILE_LIKE_LIMITS } from '../support/scripted-limits';
import { scriptedProvider } from '../support/scripted-provider';

const CHUNK = 65_536;
const PART = { uidValidity: 1, section: '2', maxBytes: 25_000_000 };

describe('ImapMailProvider.readAttachmentPart when the transfer breaks', () => {
  const cleanups: (() => Promise<void>)[] = [];

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  const start = async (options: PartDownloadOptions) => {
    const server: PartDownloadImapServer = await startPartDownloadImapServer(options);
    const provider: MailProvider = scriptedProvider(server.port, MOBILE_LIKE_LIMITS);
    cleanups.push(
      () => server.close(),
      () => provider.close(),
    );
    return { server, provider };
  };

  it('does not retry a part read after bytes reached the sink', async () => {
    const { server, provider } = await start({ sectionBytes: 10 * CHUNK, dropAtChunk: 4 });
    const sink = recordingSink();

    const rejection = await rejectionOf(provider.readAttachmentPart('INBOX', 1, PART, sink.sink));
    const listed = await provider.fetchAttachmentParts('INBOX', 1, { uidValidity: 1 });

    expect(rejection).toBeInstanceOf(Error);
    expect(sink.received()).toBeGreaterThan(0);
    expect(server.sectionFetches()).toEqual(
      [0, 1, 2, 3].map((index) => ({ connection: 1, start: index * CHUNK })),
    );
    expect(server.connections()).toBe(2);
    expect(listed?.parts.map((part) => part.section)).toEqual(['1', '2']);
  });

  it('destroys the download when the sink fails', async () => {
    const { server, provider } = await start({ sectionBytes: 20 * CHUNK });
    const failure = new Error('Disk full');
    const sink = recordingSink((index) =>
      index === 2 ? Promise.reject(failure) : Promise.resolve(),
    );

    const rejection = await rejectionOf(provider.readAttachmentPart('INBOX', 1, PART, sink.sink));
    await provider.fetchAttachmentParts('INBOX', 1, { uidValidity: 1 });

    expect(rejection).toBe(failure);
    expect(sink.chunks).toHaveLength(2);
    expect(server.sectionFetches()).toEqual([
      { connection: 1, start: 0 },
      { connection: 1, start: CHUNK },
    ]);
    expect(server.connections()).toBe(1);
  });

  it('refuses a chunk that ignores the partial range', async () => {
    const server = await startOverReturningImapServer({
      messages: 1,
      literalBytes: 20_000_000,
      ignorePartial: true,
      structure: 'calendar',
    });
    const provider = scriptedProvider(server.port, MOBILE_LIKE_LIMITS);
    cleanups.push(
      () => server.close(),
      () => provider.close(),
    );
    const sink = recordingSink();

    const rejection = await rejectionOf(provider.readAttachmentPart('INBOX', 1, PART, sink.sink));

    expect(rejection).toBeInstanceOf(ReceiveCapExceededError);
    expect(sink.received()).toBe(0);
    await server.disconnected();
    expect(server.connections()).toBe(1);
    expect(server.bytesSent()).toBeLessThan(4_000_000);
  });
});
