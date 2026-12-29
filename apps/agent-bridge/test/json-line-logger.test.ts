import { FixedClock } from '@relay/agent-launch/testing';
import { describe, expect, it } from 'vitest';
import { JsonLineLogger, errorFields } from '../src/logging';
import { MemoryOutput } from './support/memory-output';

describe('JsonLineLogger', () => {
  it('writes one JSON object per line', () => {
    const output = new MemoryOutput();
    const logger = new JsonLineLogger(output, new FixedClock('2026-12-29T10:00:00.000Z'));
    logger.info('bridge.started');
    logger.warn('launch.failed', { requestKey: 'key-1', reason: 'uncertain' });

    expect(output.text.trimEnd().split('\n')).toEqual([
      '{"time":"2026-12-29T10:00:00.000Z","level":"info","event":"bridge.started"}',
      '{"time":"2026-12-29T10:00:00.000Z","level":"warn","event":"launch.failed","requestKey":"key-1","reason":"uncertain"}',
    ]);
  });
});

describe('errorFields', () => {
  it('keeps the name and code of an error and drops its message', () => {
    const error = Object.assign(new TypeError('tajný text'), { code: 'ECONNREFUSED' });
    expect(errorFields(error)).toEqual({ error: 'TypeError', errorCode: 'ECONNREFUSED' });
    expect(errorFields(new Error('tajný text'))).toEqual({ error: 'Error' });
    expect(errorFields('tajný text')).toEqual({ error: 'unknown' });
  });
});
