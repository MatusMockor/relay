// @vitest-environment node
import { type AttachmentFile, type MailClient, MailClientError } from '@relay/client';
import { createLocalMailClient } from '@relay/client/local';
import {
  createLocalInvokeHandlers,
  createLocalMailHandlers,
  createLocalStreamHandlers,
  IpcInvokeRouter,
  IpcStreamRouter,
} from '@relay/local-runtime/ipc';
import { type LocalCoreHarness, startLocalCore } from '@relay/local-runtime/testing';
import { AccountIdSchema, ThreadIdSchema } from '@relay/shared/domain';
import type { LocalAttachmentContent } from '@relay/shared/ipc';
import type { RealtimeEvent } from '@relay/shared/realtime';
import { LOCAL_USER_ID } from '@relay/store-sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createRouterBridge } from '../support/router-bridge';

const accountStatus: RealtimeEvent = {
  type: 'account.status',
  at: '2026-12-03T10:00:00.000Z',
  data: {
    accountId: AccountIdSchema.parse('acc_1'),
    status: 'syncing',
    lastSyncedAt: null,
    error: null,
  },
};

const storedAccount = {
  id: AccountIdSchema.parse('acc_local'),
  userId: LOCAL_USER_ID,
  provider: 'imap' as const,
  displayName: 'Práca',
  senderName: 'Jana Nováková',
  email: 'jana@example.com',
  color: '#3366ff',
  isPrimary: true,
  syncIntervalSeconds: 300,
  settings: {
    imap: { host: 'imap.example.com', port: 993, secure: true },
    smtp: { host: 'smtp.example.com', port: 465, secure: true },
    username: 'jana@example.com',
  },
  status: 'connected' as const,
  lastError: null,
  lastSyncedAt: null,
  createdAt: '2026-12-03T08:00:00.000Z',
};

describe('local mail client', () => {
  let harness: LocalCoreHarness;
  let bridge: ReturnType<typeof createRouterBridge>;
  let client: MailClient | null;
  let fullBridge: () => ReturnType<typeof createRouterBridge>;

  beforeEach(() => {
    harness = startLocalCore();
    const { core } = harness;
    const deps = {
      userId: LOCAL_USER_ID,
      services: core.services,
      sync: core.sync,
      history: core.history,
      hub: core.hub,
    };
    bridge = createRouterBridge(
      new IpcInvokeRouter(createLocalMailHandlers(deps)),
      new IpcStreamRouter(createLocalStreamHandlers(core.hub)),
    );
    fullBridge = () =>
      createRouterBridge(
        new IpcInvokeRouter(createLocalInvokeHandlers(deps)),
        new IpcStreamRouter(createLocalStreamHandlers(core.hub)),
      );
    client = null;
  });

  afterEach(async () => {
    client?.dispose();
    await harness.close();
  });

  it('maps an error result to MailClientError', async () => {
    client = createLocalMailClient(bridge);

    const failure: unknown = await client
      .getThread(ThreadIdSchema.parse('thr_unknown'))
      .catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(MailClientError);
    expect(failure).toMatchObject({ code: 'not_found' });
  });

  it('forwards realtime events from local.events', async () => {
    const baseline = harness.core.hub.listenerCount;
    client = createLocalMailClient(bridge);
    const received: RealtimeEvent[] = [];
    client.subscribe((event) => received.push(event));
    await expect.poll(() => harness.core.hub.listenerCount).toBeGreaterThan(baseline);

    harness.core.hub.publish(accountStatus);

    await expect.poll(() => received).toEqual([accountStatus]);
  });

  it('uses the given attachment file factory', async () => {
    const delivered: LocalAttachmentContent[] = [];
    const file: AttachmentFile = { contentType: 'application/octet-stream', blob: new Blob() };
    client = createLocalMailClient(bridge, (content) => {
      delivered.push(content);
      return file;
    });
    const { services, repositories } = harness.core;
    await repositories.accounts.create(storedAccount);
    const draft = await services.compose.createDraft(LOCAL_USER_ID, {
      accountId: storedAccount.id,
      to: [],
      cc: [],
      bcc: [],
      subject: 'Bajty',
      body: '',
      inReplyToThreadId: null,
      inReplyToMessageId: null,
      attachments: [],
    });
    const added = await services.compose.addDraftAttachment(LOCAL_USER_ID, draft.id, {
      filename: 'bajty.bin',
      contentType: 'application/octet-stream',
      content: new Uint8Array([0, 255, 16]),
    });

    const downloaded = await client.downloadAttachment(added.attachment.id);

    expect(downloaded).toBe(file);
    expect(delivered).toEqual([
      { filename: 'bajty.bin', contentType: 'application/octet-stream', contentBase64: 'AP8Q' },
    ]);
  });

  it('looks a sent mail up through local.send.lookup', async () => {
    client = createLocalMailClient(fullBridge());
    await harness.core.repositories.accounts.create(storedAccount);

    expect(
      await client.lookupSentMail({
        accountId: storedAccount.id,
        messageIdHeader: '<chosen-1@example.com>',
      }),
    ).toEqual({ status: 'unknown' });
  });
});
