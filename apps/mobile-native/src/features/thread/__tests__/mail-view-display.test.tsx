import type { MailClient } from '@relay/client';
import type { MobileRequest } from '@relay/mobile-core';
import { AttachmentIdSchema, type Message } from '@relay/shared';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { useState } from 'react';
import { Pressable, Text } from 'react-native';
import { demoMailPages } from '../../../../test/support/demo-mail-pages';
import {
  demoClientWith,
  lastMessageOf,
  NEWSLETTER_SUBJECT,
  patchLastMessage,
  REMOTE_IMAGE_HTML,
} from '../../../../test/support/demo-threads';
import {
  layoutMailFrame,
  mailWebViewHeight,
  mailWebViewHtml,
  postFrameMessage,
} from '../../../../test/support/mail-webview-driver';
import { renderWithUrls } from '../../../../test/support/mail-view-harness';
import { RecordingUrlOpener } from '../../../../test/support/recording-url-opener';
import { renderWithClient, testServices } from '../../../../test/support/render-app';
import { HtmlMailView } from '../HtmlMailView';
import { MessageBody } from '../MessageBody';
import { mailPageRequest } from '../use-mail-page';
import { MAX_MAIL_HEIGHT, MIN_MAIL_HEIGHT } from '../use-mail-height';

const PAGE = '<!doctype html><html><body><p>Ahoj</p></body></html>';
const CID_HTML = '<p>Logo <img src="cid:logo@relay" alt="logo"></p>';

const pageOf = async (
  client: MailClient,
  message: Message,
  allowRemote: boolean,
): Promise<string> => {
  const result = await demoMailPages(client).page(mailPageRequest(message, allowRemote));
  expect(result.status).toBe('ready');
  return result.status === 'ready' ? result.page : '';
};

const newsletterWith = async (htmlBody: string) => {
  const client = demoClientWith((state) => {
    patchLastMessage(state, NEWSLETTER_SUBJECT, { htmlBody });
  });
  return { client, message: await lastMessageOf(client, NEWSLETTER_SUBJECT) };
};

function LateAttachments({ message }: { readonly message: Message }) {
  const [shown, setShown] = useState(message);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          setShown({
            ...message,
            attachments: [
              {
                id: AttachmentIdSchema.parse('att-logo'),
                filename: 'logo.png',
                contentType: 'image/png',
                size: 120,
                contentId: 'logo@relay',
                inline: true,
              },
            ],
          });
        }}
      >
        <Text>Načítať prílohy</Text>
      </Pressable>
      <MessageBody message={shown} />
    </>
  );
}

describe('HtmlMailView display', () => {
  it('sets the height from a valid frame message', async () => {
    await renderWithUrls(<HtmlMailView page={PAGE} />);
    await layoutMailFrame(390);
    expect(mailWebViewHeight()).toBe(MIN_MAIL_HEIGHT);

    await postFrameMessage(JSON.stringify({ type: 'height', value: 640 }));
    expect(mailWebViewHeight()).toBe(640);

    await postFrameMessage(JSON.stringify({ type: 'height', value: 300 }));
    expect(mailWebViewHeight()).toBe(300);

    await postFrameMessage(JSON.stringify({ type: 'height', value: 10_000_000 }));
    expect(mailWebViewHeight()).toBe(MAX_MAIL_HEIGHT);
  });

  it('ignores invalid frame messages', async () => {
    await renderWithUrls(<HtmlMailView page={PAGE} />);
    await layoutMailFrame(390);

    await postFrameMessage('not json');
    await postFrameMessage(JSON.stringify({ type: 'height', value: -5 }));
    await postFrameMessage(JSON.stringify({ type: 'height', value: '900' }));
    await postFrameMessage(JSON.stringify({ type: 'navigate', value: 900 }));
    await postFrameMessage(900);

    expect(mailWebViewHeight()).toBe(MIN_MAIL_HEIGHT);
  });

  it('shows remote images only after consent', async () => {
    const { client, message } = await newsletterWith(REMOTE_IMAGE_HTML);
    expect(message).toBeDefined();
    if (message === undefined) {
      return;
    }
    const requests: MobileRequest[] = [];
    const blocked = await pageOf(client, message, false);
    const remote = await pageOf(client, message, true);
    expect(remote).not.toBe(blocked);

    await renderWithClient(client, <MessageBody message={message} />, {
      ...testServices(client),
      pages: demoMailPages(client, requests),
      urls: new RecordingUrlOpener(),
    });

    expect(await screen.findByText('Obrázky z internetu sú skryté.')).toBeTruthy();
    expect(mailWebViewHtml()).toBe(blocked);
    expect(requests.map(({ allowRemote }) => allowRemote)).toEqual([false]);

    await fireEvent.press(screen.getByRole('button', { name: 'Zobraziť obrázky' }));

    await waitFor(() => {
      expect(mailWebViewHtml()).toBe(remote);
    });
    expect(requests.map(({ allowRemote }) => allowRemote)).toEqual([false, true]);
    expect(screen.queryByText('Obrázky z internetu sú skryté.')).toBeNull();
  });

  it('builds a new page when inline parts arrive after the first page', async () => {
    const { client, message } = await newsletterWith(CID_HTML);
    expect(message).toBeDefined();
    if (message === undefined) {
      return;
    }
    const requests: MobileRequest[] = [];
    await renderWithClient(client, <LateAttachments message={message} />, {
      ...testServices(client),
      pages: demoMailPages(client, requests),
      urls: new RecordingUrlOpener(),
    });
    await screen.findByTestId('mail-webview');

    await fireEvent.press(screen.getByRole('button', { name: 'Načítať prílohy' }));

    await waitFor(() => {
      expect(requests.map(({ inlineParts }) => inlineParts.length)).toEqual([0, 1]);
    });
  });
});
