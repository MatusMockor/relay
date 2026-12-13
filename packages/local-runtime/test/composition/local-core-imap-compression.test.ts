import {
  type CompressOfferingImapServer,
  startCompressOfferingImapServer,
} from '@relay/mail-core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  type LocalCoreHarness,
  type LocalCoreOverrides,
  startLocalCore,
} from '../support/local-core-harness';

const COMPRESS = /^\S+ COMPRESS DEFLATE$/i;

describe('createLocalCore IMAP compression', () => {
  let server: CompressOfferingImapServer;
  let harness: LocalCoreHarness | null = null;

  beforeEach(async () => {
    server = await startCompressOfferingImapServer();
  });

  afterEach(async () => {
    await harness?.close();
    harness = null;
    await server.close();
  });

  const testImap = async (overrides: LocalCoreOverrides) => {
    harness = startLocalCore(overrides);
    const result = await harness.core.services.accounts.testConnection({
      settings: {
        imap: { host: '127.0.0.1', port: server.port, secure: false },
        smtp: { host: '127.0.0.1', port: 1, secure: false },
        username: 'compress@relay.test',
      },
      password: 'compress-secret',
    });
    return result.imap;
  };

  it('keeps IMAP compression on by default', async () => {
    const imap = await testImap({});

    expect(imap).toEqual({ ok: true, error: null });
    expect(server.commands().some((line) => COMPRESS.test(line))).toBe(true);
  });

  it('tests the connection without COMPRESS when compression is off', async () => {
    const imap = await testImap({ imapCompression: false });

    expect(imap).toEqual({ ok: true, error: null });
    expect(server.commands().some((line) => COMPRESS.test(line))).toBe(false);
  });
});
