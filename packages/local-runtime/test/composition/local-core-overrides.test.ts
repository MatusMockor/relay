import { NotImplementedError, ValidationError } from '@relay/engine';
import { ThreadListQuerySchema } from '@relay/shared/api';
import type { AttachmentId, ThreadId } from '@relay/shared/domain';
import { LOCAL_USER_ID } from '@relay/store-sqlite';
import { afterEach, assert, beforeEach, describe, expect, it } from 'vitest';
import { noUploadAttachments } from '../../src/composition/no-upload-attachments';
import { unavailableUnsubscribeSender } from '../../src/composition/unavailable-unsubscribe-sender';
import { CountingAttachmentExtractor } from '../support/counting-attachment-extractor';
import { createGreenMailAccount, deliverMail, type GreenMailAccount } from '../support/greenmail';
import { imapAccountBody } from '../support/imap-account-body';
import {
  type LocalCoreHarness,
  type LocalCoreOverrides,
  startLocalCore,
} from '../support/local-core-harness';
import { RecordingUnsubscribeSender } from '../support/recording-unsubscribe-sender';

const UNSUBSCRIBE_URL = 'https://newsletter.example.com/unsubscribe?id=42';
const MISSING_ATTACHMENT = 'att_missing' as AttachmentId;

describe('createLocalCore overrides', () => {
  let mailbox: GreenMailAccount;
  let harness: LocalCoreHarness | null = null;

  const syncedThread = async (overrides: LocalCoreOverrides): Promise<ThreadId> => {
    harness = startLocalCore(overrides);
    const { core } = harness;
    const account = await core.services.accounts.create(LOCAL_USER_ID, imapAccountBody(mailbox));
    await core.sync.syncNow(account.id);
    const page = await core.services.inbox.list(
      LOCAL_USER_ID,
      ThreadListQuerySchema.parse({ view: 'inbox' }),
    );
    expect(page.items).toHaveLength(1);
    const [thread] = page.items;
    assert(thread !== undefined, 'the synced thread is missing');
    return thread.id;
  };

  beforeEach(async () => {
    mailbox = await createGreenMailAccount();
  });

  afterEach(async () => {
    await harness?.close();
    harness = null;
    await mailbox.remove();
  });

  it('uses the given unsubscribe sender', async () => {
    const sender = new RecordingUnsubscribeSender();
    await deliverMail(mailbox, {
      from: 'Newsletter <news@newsletter.example.com>',
      subject: 'Týždenný prehľad',
      text: 'Novinky tohto týždňa.',
      headers: {
        'List-Unsubscribe': `<${UNSUBSCRIBE_URL}>`,
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      },
    });
    const threadId = await syncedThread({ unsubscribeSender: sender });

    await harness?.core.services.unsubscribe.unsubscribe(LOCAL_USER_ID, threadId, UNSUBSCRIBE_URL);

    expect(sender.urls).toEqual([UNSUBSCRIBE_URL]);
  });

  it('uses the given attachment extractor', async () => {
    const extractor = new CountingAttachmentExtractor();
    await deliverMail(mailbox, {
      from: 'Jana Nováková <jana@example.com>',
      subject: 'Faktúra',
      text: 'Posielam faktúru v prílohe.',
      attachments: [
        {
          filename: 'faktura.html',
          content: 'Suma: 120 EUR',
          contentType: 'text/x-amp-html',
          contentDisposition: 'inline',
        },
      ],
    });
    const threadId = await syncedThread({ attachmentExtractor: extractor });
    const [message] =
      (await harness?.core.repositories.messages.listByThread(LOCAL_USER_ID, threadId)) ?? [];
    expect(message?.attachments).toHaveLength(1);
    const [attachment] = message?.attachments ?? [];
    assert(attachment !== undefined, 'the received attachment is missing');

    const content = await harness?.core.services.attachments.content(LOCAL_USER_ID, attachment.id);

    expect(new TextDecoder().decode(content?.content)).toBe('Suma: 120 EUR');
    expect(extractor.calls).toBe(1);
  });
});

describe('mobile adapters', () => {
  it('refuses uploads with the Slovak message', async () => {
    const attachments = noUploadAttachments();
    const upload = {
      filename: 'foto.jpg',
      contentType: 'image/jpeg',
      content: new Uint8Array([1, 2, 3]),
    };

    const refused = attachments.store.put(LOCAL_USER_ID, upload);

    await expect(refused).rejects.toBeInstanceOf(ValidationError);
    await expect(refused).rejects.toThrow('Prílohy sa v telefóne zatiaľ neposielajú');
    await expect(attachments.store.get(LOCAL_USER_ID, MISSING_ATTACHMENT)).resolves.toBeNull();
    await expect(attachments.store.delete(LOCAL_USER_ID, MISSING_ATTACHMENT)).resolves.toBe(false);
    await expect(
      attachments.blobs.listCreatedBefore({
        createdBefore: '2026-12-03T00:00:00.000Z',
        after: null,
        limit: 10,
      }),
    ).resolves.toEqual([]);
    await expect(attachments.blobs.deleteUnreferenced([MISSING_ATTACHMENT])).resolves.toEqual([]);
  });

  it('refuses one-click unsubscribe when no sender is available', async () => {
    await expect(unavailableUnsubscribeSender.sendOneClick(UNSUBSCRIBE_URL)).rejects.toBeInstanceOf(
      NotImplementedError,
    );
  });
});
