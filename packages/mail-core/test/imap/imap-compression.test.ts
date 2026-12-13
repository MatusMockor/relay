import type { GreenMailUser } from '@relay/config/test-infra';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DefaultMailProviderFactory } from '../../src';
import { buildAccount, passwordCredentials } from '../support/accounts';
import {
  type CompressOfferingImapServer,
  startCompressOfferingImapServer,
} from '../support/compress-offering-imap-server';
import { greenmailSmtp } from '../support/greenmail';
import { createTokenProvider } from '../support/provider-harness';

const USER: GreenMailUser = {
  email: 'compress@relay.test',
  login: 'compress@relay.test',
  password: 'compress-secret',
};

const COMPRESS = /^\S+ COMPRESS DEFLATE$/i;

describe('IMAP compression', () => {
  let server: CompressOfferingImapServer;
  const cleanups: (() => Promise<void>)[] = [];

  beforeEach(async () => {
    server = await startCompressOfferingImapServer();
    cleanups.push(() => server.close());
  });

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  const listThroughProvider = async (imapCompression?: boolean) => {
    const provider = new DefaultMailProviderFactory({
      tokens: createTokenProvider(),
      allowPlaintext: true,
      ...(imapCompression === undefined ? {} : { imapCompression }),
    }).create(
      buildAccount(USER, {
        settings: {
          imap: { host: '127.0.0.1', port: server.port, secure: false },
          smtp: greenmailSmtp,
          username: USER.login,
        },
      }),
      passwordCredentials(USER),
    );
    try {
      await provider.connect();
      return await provider.listMailboxes();
    } finally {
      await provider.close();
    }
  };

  it('negotiates COMPRESS=DEFLATE by default when the server offers it', async () => {
    const mailboxes = await listThroughProvider();

    expect(mailboxes.map((mailbox) => mailbox.path)).toEqual(['INBOX']);
    expect(server.commands().filter((line) => COMPRESS.test(line))).toHaveLength(1);
    expect(server.compressedSessions()).toBe(1);
  });

  it('never sends COMPRESS when compression is turned off', async () => {
    const mailboxes = await listThroughProvider(false);

    expect(mailboxes.map((mailbox) => mailbox.path)).toEqual(['INBOX']);
    expect(server.commands().some((line) => COMPRESS.test(line))).toBe(false);
    expect(server.commands().some((line) => / LIST /i.test(line))).toBe(true);
    expect(server.compressedSessions()).toBe(0);
  });
});
