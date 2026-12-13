import { attachmentReadLimit } from '@relay/engine';
import { StructuredLogger, systemClock, systemTimers } from '@relay/local-runtime';
import { MAX_ATTACHMENT_BYTES } from '@relay/shared/domain';
import { createSqliteLocalStore, openDatabase, type SqliteDatabase } from '@relay/store-sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import { RemotePowerEvents } from '../src/core/core-ports';
import {
  MOBILE_IMAP_LIMITS,
  MOBILE_REMOTE_BODY_MAX_BYTES,
  MOBILE_SOURCE_FALLBACK_MAX_BYTES,
  MOBILE_SYNC_SOURCE_LIMIT,
  type MobileCoreDeps,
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

  const depsOf = (): MobileCoreDeps => {
    const database = openDatabase(':memory:', { transactionScope: 'explicit' });
    databases.push(database);
    const logger = new StructuredLogger([], systemClock);
    return {
      store: createSqliteLocalStore(database),
      calls: new PlatformCalls(() => undefined, { timers: systemTimers, logger }),
      power: new RemotePowerEvents(),
      logger,
      clock: systemClock,
      timers: systemTimers,
    };
  };

  it('sets the mobile limits', () => {
    const input = mobileCoreInput(depsOf());

    expect(input.imapLimits).toEqual(MOBILE_IMAP_LIMITS);
    expect(input.imapCompression).toBe(false);
    expect(input.remoteBodyMaxBytes).toBe(MOBILE_REMOTE_BODY_MAX_BYTES);
    expect(input.syncSourceLimit).toEqual({ maxSourceBytes: 500_000, maxBatchBytes: 4_000_000 });
    expect(input.sourceFallbackMaxBytes).toBe(MOBILE_SOURCE_FALLBACK_MAX_BYTES);
    expect(MOBILE_SOURCE_FALLBACK_MAX_BYTES).toBe(4_000_000);
  });

  it('keeps the default history cadence without options', () => {
    expect(mobileCoreInput(depsOf())).not.toHaveProperty('historyCadence');
  });

  it('passes a history cadence on', () => {
    const input = mobileCoreInput(depsOf(), { historyCadence: { startDelayMs: 3_600_000 } });

    expect(input.historyCadence).toEqual({ startDelayMs: 3_600_000 });
  });

  it('fits the largest attachment source under the literal cap', () => {
    expect(attachmentReadLimit(MAX_ATTACHMENT_BYTES).maxSourceBytes).toBeLessThanOrEqual(
      MOBILE_IMAP_LIMITS.maxLiteralBytes,
    );
    expect(MOBILE_SYNC_SOURCE_LIMIT.maxSourceBytes).toBeLessThanOrEqual(
      MOBILE_SYNC_SOURCE_LIMIT.maxBatchBytes,
    );
    expect(MOBILE_SYNC_SOURCE_LIMIT.maxBatchBytes).toBeLessThanOrEqual(
      MOBILE_IMAP_LIMITS.maxLiteralBytes,
    );
    expect(MOBILE_IMAP_LIMITS.maxResponseBytes).toBe(
      MOBILE_IMAP_LIMITS.maxLiteralBytes + 1_048_576,
    );
  });
});
