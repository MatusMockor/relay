import {
  type ClosingTcpEndpoint,
  type CompressOfferingImapServer,
  startClosingTcpEndpoint,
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
  let smtp: ClosingTcpEndpoint;
  const cleanups: (() => Promise<void>)[] = [];

  beforeEach(async () => {
    server = await startCompressOfferingImapServer();
    cleanups.push(() => server.close());
    smtp = await startClosingTcpEndpoint();
    cleanups.push(() => smtp.close());
  });

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  const testImap = async (overrides: LocalCoreOverrides) => {
    const harness: LocalCoreHarness = startLocalCore(overrides);
    cleanups.push(() => harness.close());
    const result = await harness.core.services.accounts.testConnection({
      settings: {
        imap: { host: '127.0.0.1', port: server.port, secure: false },
        smtp: { host: '127.0.0.1', port: smtp.port, secure: false },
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
