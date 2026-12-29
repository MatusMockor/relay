import { afterEach, describe, expect, it } from 'vitest';
import {
  type LoopbackReceiver,
  startLoopbackReceiver,
} from '../../src/main/oauth/loopback-receiver';

describe('startLoopbackReceiver', () => {
  let receiver: LoopbackReceiver;

  const refuseWith = async (error: string, service?: string) => {
    receiver = await startLoopbackReceiver({
      expectedState: 'state-1',
      timeoutMs: 5_000,
      ...(service === undefined ? {} : { service }),
    });
    const query = new URLSearchParams({ state: 'state-1', error });
    const response = await fetch(`${receiver.redirectUri}?${query.toString()}`);
    expect(response.status).toBe(400);
    return receiver.code;
  };

  afterEach(async () => {
    await receiver.close();
  });

  it.each(['access_denied', 'server_error', 'temporarily_unavailable'])(
    'names the known refusal %s',
    async (code) => {
      await expect(refuseWith(code)).rejects.toMatchObject({
        message: `Google odmietol prihlásenie (${code})`,
      });
    },
  );

  it.each(['token=tajomstvo', 'ACCESS_DENIED', '<b>text</b>', ''])(
    'never repeats the unknown refusal %j',
    async (code) => {
      await expect(refuseWith(code, 'Hermes')).rejects.toMatchObject({
        message: 'Hermes odmietol prihlásenie.',
      });
    },
  );
});
