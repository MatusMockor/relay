// @vitest-environment node
import type { OutgoingMail } from '@relay/client/mobile';
import { newMailSession } from '@relay/client/mobile';
import { AccountIdSchema } from '@relay/shared';
import { checkMailSender, dispatchMail } from '@relay/client/react';
import { afterEach, describe, expect, it } from 'vitest';
import { type Cleanups, startLocalSendWorld } from '../support/local-send-world';

const IDENTITY = { messageIdHeader: '<steps-1@relay.test>' };

describe('checking the sender and dispatching the mail as separate steps', () => {
  const cleanups: Cleanups = [];

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  const setup = async () => {
    const world = await startLocalSendWorld(cleanups);
    const [account] = await world.client.listAccounts();
    const session = newMailSession(account as NonNullable<typeof account>);
    const mail: OutgoingMail = {
      session: {
        ...session,
        content: {
          ...session.content,
          to: [{ name: null, email: 'jana@relay.test' }],
          body: 'Posielam ponuku.',
        },
      },
      thread: null,
    };
    const invoked: string[] = [];
    const record = (channel: string) => () => {
      invoked.push(channel);
      return null;
    };
    world.faults.set('local.send', record('local.send'));
    world.faults.set('local.accounts.list', record('local.accounts.list'));
    return { ...world, mail, invoked };
  };

  it('accepts a sender whose account still exists and refuses one that is gone', async () => {
    const { client, mail } = await setup();
    const gone: OutgoingMail = {
      ...mail,
      session: {
        ...mail.session,
        content: { ...mail.session.content, accountId: AccountIdSchema.parse('gone') },
      },
    };

    expect(await checkMailSender(client, mail)).toBeNull();
    expect(await checkMailSender(client, gone)).toMatchObject({
      kind: 'rejected',
      error: { message: 'Účet odosielateľa už neexistuje' },
    });
  });

  it('hands the mail to the core in the same turn it is called, without asking for accounts', async () => {
    const { client, mail, invoked } = await setup();

    const sending = dispatchMail(client, mail, IDENTITY);

    expect(invoked).toEqual(['local.send']);
    expect(await sending).toMatchObject({
      kind: 'sent',
      messageIdHeader: IDENTITY.messageIdHeader,
    });
    expect(invoked).toEqual(['local.send']);
  });

  it('answers a mail it cannot build as rejected without handing it to the core', async () => {
    const { client, mail, invoked } = await setup();
    const content = { ...mail.session.content };
    Reflect.deleteProperty(content, 'subject');
    const broken: OutgoingMail = { ...mail, session: { ...mail.session, content } };

    const outcome = await dispatchMail(client, broken, IDENTITY);

    expect(outcome.kind).toBe('rejected');
    expect(outcome.kind !== 'sent' && outcome.error instanceof TypeError).toBe(true);
    expect(invoked).toEqual([]);
  });
});
