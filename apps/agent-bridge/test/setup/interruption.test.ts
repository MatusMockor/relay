import { EventEmitter } from 'node:events';
import { describe, expect, it } from 'vitest';
import { SecretInputCancelledError } from '../../src/cli/read-secret';
import { interruptible, uninterrupted } from '../../src/cli/setup/interruption';

describe('signals during setup', () => {
  it('stop interruptible work', async () => {
    const signals = new EventEmitter();
    const work = interruptible(signals, () => new Promise(() => undefined));
    signals.emit('SIGINT');
    await expect(work).rejects.toBeInstanceOf(SecretInputCancelledError);
    expect(signals.eventNames()).toEqual([]);
  });

  it('wait until a save is finished', async () => {
    const signals = new EventEmitter();
    const work = uninterrupted(signals, async () => {
      signals.emit('SIGTERM');
      return Promise.resolve('saved');
    });
    expect(await work).toEqual({ result: 'saved', wasInterrupted: true });
    expect(signals.eventNames()).toEqual([]);
  });
});
