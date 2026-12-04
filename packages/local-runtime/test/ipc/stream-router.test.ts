import { NotFoundError } from '@relay/engine';
import type { IpcStreamMessage } from '@relay/shared/ipc';
import { describe, expect, it } from 'vitest';
import { IpcStreamRouter } from '../../src/ipc/stream-router';

const settled = (messages: IpcStreamMessage[]): Promise<void> =>
  new Promise((resolve) => {
    const poll = (): void => {
      if (messages.length > 0) {
        resolve();
        return;
      }
      setTimeout(poll, 1);
    };
    poll();
  });

describe('IpcStreamRouter', () => {
  it('still sends the error message when the error reporter throws', async () => {
    const router = new IpcStreamRouter(
      {
        'local.events': () => ({
          [Symbol.asyncIterator]: () => ({
            next: () => Promise.reject(new NotFoundError('Account', 'a1')),
          }),
        }),
      },
      () => {
        JSON.parse('log sink down');
      },
    );
    const messages: IpcStreamMessage[] = [];

    const started = router.start(
      { streamId: 's1', channel: 'local.events', input: undefined },
      (message) => {
        messages.push(message);
      },
    );
    await settled(messages);

    expect(started).toEqual({ ok: true, data: { ok: true } });
    expect(messages).toEqual([
      {
        streamId: 's1',
        kind: 'error',
        error: { code: 'not_found', message: 'Account a1 was not found' },
      },
    ]);
  });
});
