import { DEFAULT_HISTORY_OPTIONS, DEFAULT_SYNC_OPTIONS } from '@relay/engine';
import { describe, expect, it } from 'vitest';
import { localSyncOptions } from '../src/composition/local-sync-options';

describe('local sync options', () => {
  it('uses a 14-day initial window because history backfill imports the older mail', () => {
    expect(localSyncOptions(undefined)).toEqual({ initialWindowDays: 14 });
    expect(DEFAULT_SYNC_OPTIONS.initialWindowDays).toBe(30);
  });

  it('merges history overrides over the engine defaults', () => {
    expect(localSyncOptions({ batch: 5 })).toEqual({
      initialWindowDays: 14,
      history: { ...DEFAULT_HISTORY_OPTIONS, batch: 5 },
    });
  });

  it('passes a source limit only when one is given', () => {
    const sourceLimit = { maxSourceBytes: 1_000_000, maxBatchBytes: 4_000_000 };

    expect(localSyncOptions(undefined, sourceLimit)).toEqual({
      initialWindowDays: 14,
      sourceLimit,
    });
    expect(DEFAULT_SYNC_OPTIONS.sourceLimit).toBeNull();
  });

  it('rejects a source limit larger than its batch budget', () => {
    expect(() =>
      localSyncOptions(undefined, { maxSourceBytes: 5_000_000, maxBatchBytes: 4_000_000 }),
    ).toThrow('maxSourceBytes must not exceed maxBatchBytes');
    expect(() =>
      localSyncOptions(undefined, { maxSourceBytes: 0, maxBatchBytes: 4_000_000 }),
    ).toThrow();
  });
});
