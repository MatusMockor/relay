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

  it.each<PastEndAnswer>(['literal', 'quoted', 'nil'])(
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

  it('fails when the first chunk of a section is absent', async () => {
    const { provider } = await start({ sectionBytes: 0, pastEnd: 'nil' });
    const sink = recordingSink();

    const rejection = await rejectionOf(provider.readAttachmentPart('INBOX', 1, PART, sink.sink));

    expect(rejection).toBeInstanceOf(ProviderError);
    expect(sink.received()).toBe(0);
  });
});
