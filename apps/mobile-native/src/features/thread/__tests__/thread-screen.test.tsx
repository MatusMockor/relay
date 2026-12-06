import type { MailClient } from '@relay/client';
import { createDemoMailClient } from '@relay/client/demo';
import type { MailPageRequest, MailPageResult } from '@relay/mobile-core';
import { AccountIdSchema, AttachmentIdSchema } from '@relay/shared';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { demoMailPages } from '../../../../test/support/demo-mail-pages';
import {
  demoClientWith,
  LONG_THREAD_SUBJECT,
  NEWSLETTER_SUBJECT,
  patchLastMessage,
  lastMessageOf,
  threadIdOf,
} from '../../../../test/support/demo-threads';
import { findRowFor } from '../../../../test/support/inbox-driver';
import { queuedMailPages } from '../../../../test/support/queued-mail-pages';
import { withRealtimeFeed } from '../../../../test/support/realtime-feed';
import { RecordingUrlOpener } from '../../../../test/support/recording-url-opener';
import { renderApp, testServices } from '../../../../test/support/render-app';
import { NATIVE_MAIL_PALETTE } from '../../../theme/mail-palette';
import { palette } from '../../../theme/palette';

const openThread = async (client: MailClient, subject: string) => {
  const requests: MailPageRequest[] = [];
  const urls = new RecordingUrlOpener();
  await renderApp(client, {
    ...testServices(client),
    pages: demoMailPages(client, requests),
    urls,
  });
  await fireEvent.press(await findRowFor(subject));
  await screen.findByRole('header', { name: subject });
  return { requests, urls };
};

const READY_PAGE: MailPageResult = {
  status: 'ready',
  page: '<!doctype html><html><head></head><body><p>Logo</p></body></html>',
  remote: false,
  skippedImages: 1,
  incomplete: false,
  textBody: 'Logo',
};

describe('ThreadScreen', () => {
  it('opens the last message and collapses older ones', async () => {
    const client = createDemoMailClient();
    const threadId = await threadIdOf(client, LONG_THREAD_SUBJECT);
    expect(threadId).not.toBeNull();
    if (threadId === null) {
      return;
    }
    const { messages } = await client.getThread(threadId);

    await openThread(client, LONG_THREAD_SUBJECT);

    expect(await screen.findAllByTestId('message-card')).toHaveLength(1);
    expect(screen.getAllByTestId('collapsed-message')).toHaveLength(messages.length - 1);
    expect(await screen.findByText(messages.at(-1)?.textBody?.split('\n')[0] ?? '')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Späť' }));
    expect(await findRowFor(LONG_THREAD_SUBJECT)).toBeTruthy();
  });

  it('expands a collapsed message', async () => {
    await openThread(createDemoMailClient(), LONG_THREAD_SUBJECT);
    const [first] = await screen.findAllByTestId('collapsed-message');
    expect(first).toBeDefined();
    if (first === undefined) {
      return;
    }

    await fireEvent.press(first);

    expect(screen.getAllByTestId('message-card')).toHaveLength(2);
    expect(screen.getAllByTestId('collapsed-message')).toHaveLength(1);
  });

  it('marks the thread read', async () => {
    const client = createDemoMailClient();
    const threadId = await threadIdOf(client, LONG_THREAD_SUBJECT);
    expect(threadId).not.toBeNull();
    if (threadId === null) {
      return;
    }
    expect((await client.getThread(threadId)).thread.unread).toBe(true);

    await openThread(client, LONG_THREAD_SUBJECT);

    await waitFor(async () => {
      expect((await client.getThread(threadId)).thread.unread).toBe(false);
    });
  });

  it('renders links in plain text mail as buttons', async () => {
    const client = demoClientWith((state) => {
      patchLastMessage(state, NEWSLETTER_SUBJECT, {
        textBody: 'Plán je tu: https://a.example/plan.\n\nOzvi sa.',
        htmlBody: null,
      });
    });
    const { urls } = await openThread(client, NEWSLETTER_SUBJECT);

    await fireEvent.press(await screen.findByRole('link', { name: 'https://a.example/plan' }));

    expect(urls.opened).toEqual(['https://a.example/plan']);
  });

  it('requests the page with the native palette and inline parts', async () => {
    const logo = AttachmentIdSchema.parse('att-logo');
    const report = AttachmentIdSchema.parse('att-report');
    const client = demoClientWith((state) => {
      patchLastMessage(state, NEWSLETTER_SUBJECT, {
        htmlBody: '<p>Logo <img src="cid:logo@relay" alt="logo"></p>',
        attachments: [
          {
            id: logo,
            filename: 'logo.png',
            contentType: 'image/png',
            size: 120,
            contentId: 'logo@relay',
            inline: true,
          },
          {
            id: report,
            filename: 'report.pdf',
            contentType: 'application/pdf',
            size: 4000,
            contentId: null,
            inline: false,
          },
        ],
      });
    });

    const message = await lastMessageOf(client, NEWSLETTER_SUBJECT);
    const { requests } = await openThread(client, NEWSLETTER_SUBJECT);

    await screen.findByTestId('mail-webview');
    expect(NATIVE_MAIL_PALETTE).toMatchObject({ scheme: 'dark', background: palette.panel });
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({
      kind: 'mail.page',
      messageId: message?.id,
      allowRemote: false,
      palette: NATIVE_MAIL_PALETTE,
      inlineParts: [{ attachmentId: logo, contentId: 'logo@relay', contentType: 'image/png' }],
    });
  });

  const openWithFeed = async (results: readonly MailPageResult[]) => {
    const demo = createDemoMailClient();
    const feed = withRealtimeFeed(demo);
    const message = await lastMessageOf(demo, NEWSLETTER_SUBJECT);
    const accountId = message?.accountId ?? AccountIdSchema.parse('acc_missing');
    const queued = queuedMailPages(results);
    const requests: MailPageRequest[] = [];
    await renderApp(feed.client, {
      ...testServices(feed.client),
      pages: {
        page: (request) => {
          requests.push(request);
          return queued.page(request);
        },
      },
      urls: new RecordingUrlOpener(),
    });
    await fireEvent.press(await findRowFor(NEWSLETTER_SUBJECT));
    const connect = () =>
      feed.emit({
        type: 'account.status',
        at: new Date().toISOString(),
        data: { accountId, status: 'connected', lastSyncedAt: null, error: null },
      });
    return { requests, connect };
  };

  it('reloads an offline message after a successful sync', async () => {
    const { connect } = await openWithFeed([
      { status: 'offline' },
      { status: 'empty', textBody: 'Po synchronizácii.' },
    ]);
    expect(
      await screen.findByText('Táto správa nie je uložená offline. Zobrazí sa, keď budeš online.'),
    ).toBeTruthy();

    await connect();

    expect(await screen.findByText('Po synchronizácii.')).toBeTruthy();
  });

  it('reloads a page whose inline images could not be read offline after a reconnect', async () => {
    const { requests, connect } = await openWithFeed([
      { ...READY_PAGE, incomplete: true },
      { status: 'empty', textBody: 'Obrázky sú načítané.' },
    ]);
    await screen.findByTestId('mail-webview');

    await connect();

    expect(await screen.findByText('Obrázky sú načítané.')).toBeTruthy();
    expect(requests).toHaveLength(2);
  });

  it('keeps a complete page after a reconnect', async () => {
    const { requests, connect } = await openWithFeed([
      READY_PAGE,
      { status: 'empty', textBody: 'Znova načítané.' },
    ]);
    await screen.findByTestId('mail-webview');

    await connect();
    await act(() => new Promise<void>((resolve) => setImmediate(resolve)));

    expect(screen.getByTestId('mail-webview')).toBeTruthy();
    expect(screen.queryByText('Znova načítané.')).toBeNull();
    expect(requests).toHaveLength(1);
  });
});
