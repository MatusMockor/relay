import { ProviderError } from '@relay/engine';
import { afterEach, describe, expect, it } from 'vitest';
import {
  type PartDownloadOptions,
  type PastEndAnswer,
  startPartDownloadImapServer,
} from '../support/part-download-imap-server';
import { recordingSink } from '../support/recording-sink';
import { rejectionOf } from '../support/rejection';
import { MOBILE_LIKE_LIMITS } from '../support/scripted-limits';
import { scriptedProvider } from '../support/scripted-provider';

const CHUNK = 65_536;
const PART = { uidValidity: 1, section: '2', maxBytes: 25_000_000 };
const DECODED_CHUNK = (CHUNK / 4) * 3;

describe('ImapMailProvider.readAttachmentPart at the end of a section', () => {
  const cleanups: (() => Promise<void>)[] = [];

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  const start = async (options: PartDownloadOptions) => {
    const server = await startPartDownloadImapServer(options);
    const provider = scriptedProvider(server.port, MOBILE_LIKE_LIMITS);
    cleanups.push(
      () => server.close(),
      () => provider.close(),
    );
    return { server, provider };
  };

  it.each<PastEndAnswer>(['literal', 'quoted', 'nil', 'omitted'])(
    'ends a section of whole chunks when the fetch past its end answers %s',
    async (pastEnd) => {
      const { server, provider } = await start({ sectionBytes: 2 * CHUNK, pastEnd });
      const sink = recordingSink();

      const result = await provider.readAttachmentPart('INBOX', 1, PART, sink.sink);

      expect(result).toEqual({ kind: 'read', bytes: 2 * DECODED_CHUNK });
      expect(sink.received()).toBe(2 * DECODED_CHUNK);
      expect(server.sectionFetches().map((entry) => entry.start)).toEqual([0, CHUNK, 2 * CHUNK]);
    },
  );

  it.each<PastEndAnswer>(['literal', 'quoted', 'nil', 'omitted'])(
    'ends whole chunks against an overstated size after a repeated %s answer',
    async (pastEnd) => {
      const { server, provider } = await start({
        sectionBytes: 3 * CHUNK,
        servedBytes: 2 * CHUNK,
        pastEnd,
      });
      const sink = recordingSink();

      const result = await provider.readAttachmentPart('INBOX', 1, PART, sink.sink);

      expect(result).toEqual({ kind: 'read', bytes: 2 * DECODED_CHUNK });
      expect(server.sectionFetches().map((entry) => entry.start)).toEqual([
        0,
        CHUNK,
        2 * CHUNK,
        2 * CHUNK,
      ]);
    },
  );

  it('ends a short chunk at its declared size without another fetch', async () => {
    const { server, provider } = await start({ sectionBytes: CHUNK + 100 });
    const sink = recordingSink();

    const result = await provider.readAttachmentPart('INBOX', 1, PART, sink.sink);

    expect(result).toEqual({ kind: 'read', bytes: DECODED_CHUNK + 75 });
    expect(server.sectionFetches().map((entry) => entry.start)).toEqual([0, CHUNK, CHUNK + 100]);
  });

  it('ends a short chunk below an overstated size once the confirmation stays empty', async () => {
    const { server, provider } = await start({ sectionBytes: 3 * CHUNK, servedBytes: CHUNK + 100 });
    const sink = recordingSink();

    const result = await provider.readAttachmentPart('INBOX', 1, PART, sink.sink);

    expect(result).toEqual({ kind: 'read', bytes: DECODED_CHUNK + 75 });
    expect(server.sectionFetches().map((entry) => entry.start)).toEqual([
      0,
      CHUNK,
      CHUNK + 100,
      CHUNK + 100,
    ]);
  });

  it('continues byte-exact after a single omission below the declared size', async () => {
    const sectionBytes = 3 * CHUNK + 4;
    const { server, provider } = await start({ sectionBytes, omitOnceAt: CHUNK });
    const sink = recordingSink();

    const result = await provider.readAttachmentPart('INBOX', 1, PART, sink.sink);

    const expected = new Uint8Array(Buffer.from('x'.repeat(sectionBytes), 'base64'));
    expect(result).toEqual({ kind: 'read', bytes: expected.byteLength });
    expect(sink.content()).toEqual(expected);
    expect(server.sectionFetches().map((entry) => entry.start)).toEqual([
      0,
      CHUNK,
      CHUNK,
      2 * CHUNK,
      3 * CHUNK,
      3 * CHUNK + 4,
    ]);
  });

  it.each<PastEndAnswer>(['nil', 'omitted'])(
    'fails when the first chunk of a declared section answers %s',
    async (pastEnd) => {
      const { provider } = await start({ sectionBytes: CHUNK, servedBytes: 0, pastEnd });
      const sink = recordingSink();

      const rejection = await rejectionOf(provider.readAttachmentPart('INBOX', 1, PART, sink.sink));

      expect(rejection).toBeInstanceOf(ProviderError);
      expect(sink.received()).toBe(0);
    },
  );

  it.each<PastEndAnswer>(['literal', 'quoted'])(
    'reads an empty part when the first chunk of an overstated section answers %s',
    async (pastEnd) => {
      const { server, provider } = await start({ sectionBytes: 200, servedBytes: 0, pastEnd });
      const sink = recordingSink();

      const result = await provider.readAttachmentPart('INBOX', 1, PART, sink.sink);

      expect(result).toEqual({ kind: 'read', bytes: 0 });
      expect(server.sectionFetches().map((entry) => entry.start)).toEqual([0]);
    },
  );

  it('fails when the first chunk of a section declared empty is omitted', async () => {
    const { provider } = await start({ sectionBytes: 0, pastEnd: 'omitted' });
    const sink = recordingSink();

    const rejection = await rejectionOf(provider.readAttachmentPart('INBOX', 1, PART, sink.sink));

    expect(rejection).toBeInstanceOf(ProviderError);
  });

  it('reads a section declared empty whose first chunk answers NIL', async () => {
    const { provider } = await start({ sectionBytes: 0, pastEnd: 'nil' });
    const sink = recordingSink();

    const result = await provider.readAttachmentPart('INBOX', 1, PART, sink.sink);

    expect(result).toEqual({ kind: 'read', bytes: 0 });
    expect(sink.received()).toBe(0);
  });
});
