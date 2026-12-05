import { attachmentReadLimit } from '@relay/engine';
import { StructuredLogger, systemClock, systemTimers } from '@relay/local-runtime';
import { MAX_ATTACHMENT_BYTES } from '@relay/shared/domain';
import { createSqliteLocalStore, openDatabase, type SqliteDatabase } from '@relay/store-sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import { RemotePowerEvents } from '../src/core/core-ports';
import {
  MOBILE_IMAP_LIMITS,
  MOBILE_REMOTE_BODY_MAX_BYTES,
  mobileCoreInput,
} from '../src/core/mobile-core-input';
import { PlatformCalls } from '../src/core/platform-calls';

describe('mobileCoreInput', () => {
  const databases: SqliteDatabase[] = [];

  afterEach(() => {
    databases.splice(0).forEach((database) => {
      database.close();
    });
  });

  it('sets the mobile limits', () => {
    const database = openDatabase(':memory:', { transactionScope: 'explicit' });
    databases.push(database);
    const logger = new StructuredLogger([], systemClock);
    const input = mobileCoreInput({
      store: createSqliteLocalStore(database),
      calls: new PlatformCalls(() => undefined, { timers: systemTimers, logger }),
      power: new RemotePowerEvents(),
      logger,
      clock: systemClock,
      timers: systemTimers,
    });

    expect(input.imapLimits).toEqual(MOBILE_IMAP_LIMITS);
    expect(input.remoteBodyMaxBytes).toBe(MOBILE_REMOTE_BODY_MAX_BYTES);
  });

  it('fits the largest attachment source under the literal cap', () => {
    expect(attachmentReadLimit(MAX_ATTACHMENT_BYTES).maxSourceBytes).toBeLessThanOrEqual(
      MOBILE_IMAP_LIMITS.maxLiteralBytes,
    );
    expect(MOBILE_IMAP_LIMITS.maxResponseBytes).toBe(
      MOBILE_IMAP_LIMITS.maxLiteralBytes + 1_048_576,
    );
  });
});
