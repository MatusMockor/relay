// @vitest-environment node
import type { OutgoingMail } from '@relay/client/mobile';
import { newMailSession } from '@relay/client/mobile';
import type { IpcResult } from '@relay/shared/ipc';
import { afterEach, describe, expect, it } from 'vitest';
import { deliverMail } from '../support/deliver-mail';
import type { Fault } from '../support/faulty-bridge';
import { type Cleanups, startLocalSendWorld } from '../support/local-send-world';

const IDENTITY = { messageIdHeader: '<chosen-1@relay.test>' };
const LATER = '2026-12-31T08:00:00.000Z';

const answering =
  (result: IpcResult<unknown>): Fault =>
  () =>
    Promise.resolve(result);

describe('checkMailSender and dispatchMail against the answers of the core', () => {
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
    const deliver = (fault: Fault) => {
      world.faults.set('local.send', fault);
      return deliverMail(world.client, mail, IDENTITY);
    };
    return { ...world, deliver };
  };

  it('keeps the chosen Message-ID when the response has none or an empty one', async () => {
    const { deliver, threadId } = await setup();

    for (const messageIdHeader of [null, '', ' ']) {
      expect(
        await deliver(answering({ ok: true, data: { status: 'sent', messageIdHeader, threadId } })),
      ).toEqual({ kind: 'sent', messageIdHeader: IDENTITY.messageIdHeader, threadId });
    }
  });

  it('treats a scheduled response as accepted', async () => {
    const { deliver, accountId } = await setup();
    const scheduledSend = {
      id: 'scheduled-1',
      userId: 'local',
      accountId,
      draftId: 'draft-1',
      scheduledAt: LATER,
      status: 'pending',
      error: null,
      sentAt: null,
      createdAt: LATER,
    };

    expect(
      await deliver(answering({ ok: true, data: { status: 'scheduled', scheduledSend } })),
    ).toEqual({ kind: 'sent', messageIdHeader: IDENTITY.messageIdHeader, threadId: null });
  });

  it('reports uncertain when the core marks the delivery uncertain or its reply is lost', async () => {
    const { deliver } = await setup();
    const lost = {
      code: 'internal',
      message: 'Spojenie sa prerušilo.',
      delivery: 'uncertain',
    } as const;

    expect(await deliver(answering({ ok: false, error: lost }))).toMatchObject({
      kind: 'uncertain',
      error: { code: 'internal', delivery: 'uncertain' },
    });
    expect(
      await deliver(() => Promise.reject(new Error('Spojenie s jadrom sa zatvorilo'))),
    ).toMatchObject({ kind: 'uncertain' });
  });

  it('reports rejected when the core refuses the mail', async () => {
    const { deliver } = await setup();
    const refusal = { code: 'provider_error', message: 'Schránka je plná' } as const;

    expect(await deliver(answering({ ok: false, error: refusal }))).toMatchObject({
      kind: 'rejected',
      error: { code: 'provider_error', delivery: null },
    });
  });
});
