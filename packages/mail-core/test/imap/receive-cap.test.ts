import type { GreenMailUser } from '@relay/config/test-infra';
import { ImapFlow } from 'imapflow';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  ReceiveCapExceededError,
  ReceiveCapUnavailableError,
  streamerLimitsOf,
  withReceiveCap,
} from '../../src/imap/receive-cap';
import { createGreenMailUser, deleteGreenMailUser, greenmailImap } from '../support/greenmail';
import { rawMail } from '../support/raw-mail';

const unconnected = () =>
  new ImapFlow({
    host: '127.0.0.1',
    port: 1,
    logger: false,
    maxLiteralSize: 1000,
    maxResponseSize: 2000,
  });

describe('streamerLimitsOf', () => {
  it('finds the streamer limits of an imapflow client', () => {
    expect(streamerLimitsOf(unconnected())).toEqual({
      maxLiteralSize: 1000,
      maxResponseSize: 2000,
    });
  });

  it('returns null without streamer limits', () => {
    expect(streamerLimitsOf({})).toBeNull();
    expect(streamerLimitsOf({ streamer: { maxLiteralSize: 1000 } })).toBeNull();
    expect(streamerLimitsOf(null)).toBeNull();
  });
});

describe('withReceiveCap against GreenMail', () => {
  let user: GreenMailUser;
  let client: ImapFlow;

  beforeEach(async () => {
    user = await createGreenMailUser();
    client = new ImapFlow({
      ...greenmailImap,
      auth: { user: user.login, pass: user.password },
      logger: false,
    });
    client.on('error', () => undefined);
    await client.connect();
  });

  afterEach(async () => {
    await client.logout().catch(() => undefined);
    await deleteGreenMailUser(user);
  });

  it('lowers the caps during the read and restores them', async () => {
    const connectionCaps = streamerLimitsOf(client);

    const during = await withReceiveCap(client, 10_000, () =>
      Promise.resolve(streamerLimitsOf(client)),
    );

    expect(during).toEqual({ maxLiteralSize: 10_000, maxResponseSize: 75_536 });
    expect(streamerLimitsOf(client)).toEqual(connectionCaps);
    await expect(
      withReceiveCap(client, 10_000, () => Promise.reject(new Error('read failed'))),
    ).rejects.toThrow('read failed');
    expect(streamerLimitsOf(client)).toEqual(connectionCaps);
  });

  it('never raises a cap', async () => {
    const limits = await withReceiveCap(client, 10_000, (cap) => {
      cap.narrow(50_000);
      return Promise.resolve(streamerLimitsOf(client));
    });

    expect(limits).toEqual({ maxLiteralSize: 10_000, maxResponseSize: 75_536 });
  });

  it('narrows the cap for the rest of the read', async () => {
    const limits = await withReceiveCap(client, 10_000, (cap) => {
      cap.narrow(4_000);
      return Promise.resolve(streamerLimitsOf(client));
    });

    expect(limits).toEqual({ maxLiteralSize: 4_000, maxResponseSize: 69_536 });
  });

  it('turns a literal over the cap into ReceiveCapExceededError', async () => {
    const source = rawMail({ to: user.email, subject: 'veľká', body: 'x'.repeat(50_000) });
    await client.append('INBOX', Buffer.from(source));
    const lock = await client.getMailboxLock('INBOX');

    const read = withReceiveCap(client, 10_000, () =>
      client.fetchOne('1', { uid: true, source: true }),
    ).finally(() => {
      lock.release();
    });

    const error = await read.catch((failure: unknown) => failure);
    expect(error).toBeInstanceOf(ReceiveCapExceededError);
    expect(error).toMatchObject({ maxSize: 10_000 });
    expect(error instanceof ReceiveCapExceededError && error.literalSize > 50_000).toBe(true);
  });

  it('refuses to read when the limits are missing', async () => {
    const stripped = Object.assign(unconnected(), { streamer: null });
    let called = false;

    await expect(
      withReceiveCap(stripped, 10_000, () => {
        called = true;
        return Promise.resolve();
      }),
    ).rejects.toBeInstanceOf(ReceiveCapUnavailableError);
    expect(called).toBe(false);
  });
});
