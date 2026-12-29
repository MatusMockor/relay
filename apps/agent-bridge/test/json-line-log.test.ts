import { FixedClock } from '@relay/agent-launch/testing';
import { describe, expect, it } from 'vitest';
import { JsonLineLog } from '../src/logging';
import { MemoryOutput } from './support/memory-output';

describe('JsonLineLog', () => {
  it('writes one JSON object with a level per line', () => {
    const output = new MemoryOutput();
    const log = new JsonLineLog(output, new FixedClock('2026-12-29T10:00:00.000Z'));
    log.write({ event: 'bridge-starting' });
    log.write({ event: 'launch-failed', draftId: 'draft-1', reason: 'uncertain' });

    expect(output.text.trimEnd().split('\n')).toEqual([
      '{"time":"2026-12-29T10:00:00.000Z","level":"info","event":"bridge-starting"}',
      '{"time":"2026-12-29T10:00:00.000Z","level":"warn","event":"launch-failed","draftId":"draft-1","reason":"uncertain"}',
    ]);
  });
});
