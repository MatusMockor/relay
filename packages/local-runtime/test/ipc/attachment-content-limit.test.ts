import { ThreadListQuerySchema } from '@relay/shared/api';
import type { AttachmentId } from '@relay/shared/domain';
import { LOCAL_USER_ID } from '@relay/store-sqlite';
import { afterEach, assert, beforeEach, describe, expect, it } from 'vitest';
import { createAttachmentHandlers } from '../../src/handlers/attachment-handlers';
import { IpcInvokeRouter } from '../../src/ipc/invoke-router';
import { createGreenMailAccount, deliverMail, type GreenMailAccount } from '../support/greenmail';
import { imapAccountBody } from '../support/imap-account-body';
import { type LocalCoreHarness, startLocalCore } from '../support/local-core-harness';

const PAYLOAD = Buffer.alloc(3_000_000, 7);

describe('local.attachments.content with a size limit', () => {
  let harness: LocalCoreHarness;
  let mailbox: GreenMailAccount;
  let router: IpcInvokeRouter;

  const receivedAttachmentId = async (): Promise<AttachmentId> => {
    const { services, sync } = harness.core;
    const account = await services.accounts.create(LOCAL_USER_ID, imapAccountBody(mailbox));
    await sync.syncNow(account.id);
    const page = await services.inbox.list(
      LOCAL_USER_ID,
      ThreadListQuerySchema.parse({ view: 'inbox' }),
    );
    const threadId = page.items[0]?.id;
    assert(threadId !== undefined, 'the synced thread is missing');
    const thread = await services.threads.getDetail(LOCAL_USER_ID, threadId);
    const attachmentId = thread.messages[0]?.attachments[0]?.id;
    assert(attachmentId !== undefined, 'the received attachment is missing');
    return attachmentId;
  };

  beforeEach(async () => {
    harness = startLocalCore();
    router = new IpcInvokeRouter(createAttachmentHandlers(harness.core.services, LOCAL_USER_ID));
    mailbox = await createGreenMailAccount();
    await deliverMail(mailbox, {
      from: 'Jana <jana@example.com>',
      subject: 'Veľká príloha',
      text: 'V prílohe sú tri megabajty.',
      attachments: [{ filename: 'velka.bin', content: PAYLOAD }],
    });
  });

  afterEach(async () => {
    await mailbox.remove();
    await harness.close();
  });

  it('refuses an attachment over maxBytes as validation_failed', async () => {
    const attachmentId = await receivedAttachmentId();

    const result = await router.dispatch({
      channel: 'local.attachments.content',
      input: { attachmentId, maxBytes: 1_000_000 },
    });

    expect(result).toMatchObject({ ok: false, error: { code: 'validation_failed' } });
  });

  it('returns the full payload without maxBytes', async () => {
    const attachmentId = await receivedAttachmentId();

    const result = await router.dispatch({
      channel: 'local.attachments.content',
      input: { attachmentId },
    });

    expect(result).toMatchObject({
      ok: true,
      data: { filename: 'velka.bin', contentBase64: PAYLOAD.toString('base64') },
    });
  });

  it('rejects maxBytes above the attachment cap', async () => {
    const result = await router.dispatch({
      channel: 'local.attachments.content',
      input: { attachmentId: 'att_any', maxBytes: 25 * 1024 * 1024 + 1 },
    });

    expect(result).toMatchObject({ ok: false, error: { code: 'validation_failed' } });
  });
});
