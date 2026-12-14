import { ThreadListQuerySchema } from '@relay/shared/api';
import { LOCAL_USER_ID } from '@relay/store-sqlite';
import { afterEach, assert, beforeEach, describe, expect, it } from 'vitest';
import {
  createLocalInvokeHandlers,
  createLocalMailHandlers,
  type LocalIpcDeps,
} from '../../src/handlers/local-handlers';
import { IpcInvokeRouter } from '../../src/ipc/invoke-router';
import { createGreenMailAccount, deliverMail, type GreenMailAccount } from '../support/greenmail';
import { imapAccountBody } from '../support/imap-account-body';
import { type LocalCoreHarness, startLocalCore } from '../support/local-core-harness';

const DESKTOP_LOCAL_CHANNELS = [
  'local.accounts.create',
  'local.accounts.delete',
  'local.accounts.list',
  'local.accounts.mailboxes',
  'local.accounts.reorder',
  'local.accounts.testConnection',
  'local.accounts.update',
  'local.ai.getJob',
  'local.attachments.content',
  'local.automations.apply',
  'local.automations.history',
  'local.automations.list',
  'local.automations.preview',
  'local.automations.replace',
  'local.automations.restoreDefault',
  'local.automations.undoActivity',
  'local.automations.undoSince',
  'local.calendar.failedInvitations.dismiss',
  'local.calendar.failedInvitations.list',
  'local.calendar.failedInvitations.retry',
  'local.calendar.google.createEvent',
  'local.calendar.google.deleteEvent',
  'local.calendar.google.disconnect',
  'local.calendar.google.overview',
  'local.calendar.google.respond',
  'local.calendar.google.sync',
  'local.calendar.google.updateCalendar',
  'local.calendar.invitations',
  'local.calendar.occurrences',
  'local.calendar.rsvp',
  'local.calendar.subscriptions.create',
  'local.calendar.subscriptions.delete',
  'local.calendar.subscriptions.list',
  'local.calendar.subscriptions.refresh',
  'local.calendar.subscriptions.update',
  'local.drafts.attachments.add',
  'local.drafts.attachments.forward',
  'local.drafts.attachments.remove',
  'local.drafts.create',
  'local.drafts.delete',
  'local.drafts.list',
  'local.drafts.update',
  'local.labels.create',
  'local.labels.delete',
  'local.labels.list',
  'local.labels.update',
  'local.mailboxes.create',
  'local.mailboxes.delete',
  'local.mailboxes.update',
  'local.messages.body',
  'local.scheduled.cancel',
  'local.scheduled.list',
  'local.search.server',
  'local.send',
  'local.send.lookup',
  'local.settings.get',
  'local.settings.update',
  'local.splits.list',
  'local.splits.preview',
  'local.splits.replace',
  'local.sync.folder',
  'local.sync.history',
  'local.sync.now',
  'local.sync.offline',
  'local.taskSystems.connect',
  'local.taskSystems.disconnect',
  'local.taskSystems.list',
  'local.taskSystems.tasks',
  'local.tasks.create',
  'local.tasks.list',
  'local.tasks.update',
  'local.threads.action',
  'local.threads.deleteForever',
  'local.threads.get',
  'local.threads.list',
  'local.threads.markFolderRead',
  'local.threads.prepareAi',
  'local.threads.requestSummary',
  'local.threads.unsubscribe',
  'local.threads.unsubscribeOptions',
  'local.threads.updateChecklist',
];

describe('local IPC handlers', () => {
  let harness: LocalCoreHarness;
  let deps: LocalIpcDeps;

  beforeEach(() => {
    harness = startLocalCore();
    const { core } = harness;
    deps = {
      userId: LOCAL_USER_ID,
      services: core.services,
      sync: core.sync,
      history: core.history,
      hub: core.hub,
    };
  });

  afterEach(async () => {
    await harness.close();
  });

  it('serves the mail subset through the router', async () => {
    const router = new IpcInvokeRouter(createLocalMailHandlers(deps));

    expect(await router.dispatch({ channel: 'local.accounts.list', input: undefined })).toEqual({
      ok: true,
      data: [],
    });
  });

  it('answers not_implemented for calendar channels on mobile', async () => {
    const router = new IpcInvokeRouter(createLocalMailHandlers(deps));

    const result = await router.dispatch({
      channel: 'local.calendar.subscriptions.list',
      input: undefined,
    });

    expect(result).toMatchObject({ ok: false, error: { code: 'not_implemented' } });
  });

  it('keeps the full desktop set', () => {
    expect(Object.keys(createLocalInvokeHandlers(deps)).sort()).toEqual(DESKTOP_LOCAL_CHANNELS);
  });

  describe('with a GreenMail mailbox', () => {
    let mailbox: GreenMailAccount;

    beforeEach(async () => {
      mailbox = await createGreenMailAccount();
    });

    afterEach(async () => {
      await mailbox.remove();
    });

    it('returns attachment content as base64 without Buffer', async () => {
      const router = new IpcInvokeRouter(createLocalMailHandlers(deps));
      await deliverMail(mailbox, {
        from: 'Jana <jana@example.com>',
        subject: 'Bajty',
        text: 'V prílohe tri bajty.',
        attachments: [{ filename: 'bajty.bin', content: Buffer.from([0, 255, 16]) }],
      });
      const account = await deps.services.accounts.create(LOCAL_USER_ID, imapAccountBody(mailbox));
      await deps.sync.syncNow(account.id);
      const page = await deps.services.inbox.list(
        LOCAL_USER_ID,
        ThreadListQuerySchema.parse({ view: 'inbox' }),
      );
      const threadId = page.items[0]?.id;
      assert(threadId !== undefined, 'the synced thread is missing');
      const thread = await deps.services.threads.getDetail(LOCAL_USER_ID, threadId);
      const attachmentId = thread.messages[0]?.attachments[0]?.id;
      assert(attachmentId !== undefined, 'the received attachment is missing');

      const content = await router.dispatch({
        channel: 'local.attachments.content',
        input: { attachmentId },
      });

      expect(content).toMatchObject({ ok: true, data: { contentBase64: 'AP8Q' } });
    });
  });
});
