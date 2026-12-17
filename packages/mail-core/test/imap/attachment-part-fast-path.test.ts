import { afterEach, describe, expect, it } from 'vitest';
import {
  type PartDownloadOptions,
  startPartDownloadImapServer,
} from '../support/part-download-imap-server';
import { recordingSink } from '../support/recording-sink';
import { MOBILE_LIKE_LIMITS } from '../support/scripted-limits';
import { scriptedProvider } from '../support/scripted-provider';

const SECTION_BYTES = 200_000;
const DECODED_BYTES = (SECTION_BYTES / 4) * 3;

describe('ImapMailProvider.readAttachmentPart fast path', () => {
  const cleanups: (() => Promise<void>)[] = [];

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  const start = async (options: PartDownloadOptions, bounded: boolean) => {
    const server = await startPartDownloadImapServer(options);
    const provider = scriptedProvider(server.port, bounded ? MOBILE_LIKE_LIMITS : undefined);
    cleanups.push(
      () => server.close(),
      () => provider.close(),
    );
    return { server, provider };
  };

  it('fetches an unbounded part in one round trip and skips a repeat BODYSTRUCTURE', async () => {
    const { server, provider } = await start({ sectionBytes: SECTION_BYTES }, false);
    const sink = recordingSink();

    const listed = await provider.fetchAttachmentParts('INBOX', 1, { uidValidity: 1 });
    const part = listed?.parts.find((entry) => entry.section === '2');
    expect(part?.encodedBytes).toBe(SECTION_BYTES);

    const result = await provider.readAttachmentPart(
      'INBOX',
      1,
      {
        uidValidity: 1,
        section: '2',
        maxBytes: Number.POSITIVE_INFINITY,
        encoding: part?.encoding,
        encodedBytes: part?.encodedBytes,
      },
      sink.sink,
    );

    expect(result).toEqual({ kind: 'read', bytes: DECODED_BYTES });
    expect(sink.content()).toEqual(
      new Uint8Array(Buffer.from('x'.repeat(SECTION_BYTES), 'base64')),
    );
    expect(server.bodyStructureFetches()).toBe(1);
    expect(server.sectionFetches()).toEqual([{ connection: 1, start: 0, full: true }]);
  });

  it('keeps chunked streaming on mobile-bounded providers while skipping duplicate BODYSTRUCTURE', async () => {
    const { server, provider } = await start({ sectionBytes: SECTION_BYTES }, true);
    const sink = recordingSink();

    const listed = await provider.fetchAttachmentParts('INBOX', 1, { uidValidity: 1 });
    const part = listed?.parts.find((entry) => entry.section === '2');

    const result = await provider.readAttachmentPart(
      'INBOX',
      1,
      {
        uidValidity: 1,
        section: '2',
        maxBytes: 25_000_000,
        encoding: part?.encoding,
        encodedBytes: part?.encodedBytes,
      },
      sink.sink,
    );

    expect(result).toEqual({ kind: 'read', bytes: DECODED_BYTES });
    expect(server.bodyStructureFetches()).toBe(1);
    expect(server.sectionFetches().every((entry) => entry.full !== true)).toBe(true);
    expect(server.sectionFetches().length).toBeGreaterThan(1);
  });
});
