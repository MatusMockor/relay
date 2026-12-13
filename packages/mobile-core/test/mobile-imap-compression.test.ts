import { createLocalCore, StructuredLogger, systemClock, systemTimers } from '@relay/local-runtime';
import {
  type ClosingTcpEndpoint,
  type CompressOfferingImapServer,
  startClosingTcpEndpoint,
  startCompressOfferingImapServer,
} from '@relay/mail-core/testing';
import { createSqliteLocalStore, openDatabase } from '@relay/store-sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RemotePowerEvents } from '../src/core/core-ports';
import { mobileCoreInput } from '../src/core/mobile-core-input';
import { PlatformCalls } from '../src/core/platform-calls';

const COMPRESS = /^\S+ COMPRESS DEFLATE$/i;

describe('mobile IMAP compression', () => {
  let server: CompressOfferingImapServer;
  let smtp: ClosingTcpEndpoint;
  const cleanups: (() => Promise<void> | void)[] = [];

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

  const mobileCore = () => {
    const database = openDatabase(':memory:', { transactionScope: 'explicit' });
    cleanups.push(() => {
      database.close();
    });
    const logger = new StructuredLogger([], systemClock);
    const input = mobileCoreInput({
      store: createSqliteLocalStore(database),
      calls: new PlatformCalls(() => undefined, { timers: systemTimers, logger }),
      power: new RemotePowerEvents(),
      logger,
      clock: systemClock,
      timers: systemTimers,
    });
    const core = createLocalCore({ ...input, allowPlaintextMail: true });
    cleanups.push(() => core.close());
    return core;
  };

  it('tests an account connection without negotiating COMPRESS', async () => {
    const result = await mobileCore().services.accounts.testConnection({
      settings: {
        imap: { host: '127.0.0.1', port: server.port, secure: false },
        smtp: { host: '127.0.0.1', port: smtp.port, secure: false },
        username: 'compress@relay.test',
      },
      password: 'compress-secret',
    });

    expect(result.imap).toEqual({ ok: true, error: null });
    expect(server.commands().some((line) => / LOGIN /i.test(line))).toBe(true);
    expect(server.commands().some((line) => COMPRESS.test(line))).toBe(false);
  });
});
