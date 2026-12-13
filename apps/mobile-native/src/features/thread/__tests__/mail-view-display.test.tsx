import type { MailClient } from '@relay/client';
import type { MailPageRequest } from '@relay/mobile-core';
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
  mailWebViewHeight,
  mailWebViewHtml,
  postFrameMessage,
} from '../../../../test/support/mail-webview-driver';
import { renderWithUrls } from '../../../../test/support/mail-view-harness';
import { RecordingUrlOpener } from '../../../../test/support/recording-url-opener';
import { renderWithClient, testServices } from '../../../../test/support/render-app';
import { HtmlMailView } from '../HtmlMailView';
import { MessageBody } from '../MessageBody';
import { palette } from '../../../theme/palette';
import { mailPageRequest } from '../use-mail-page';
import { MAX_MAIL_HEIGHT, MIN_MAIL_HEIGHT } from '../use-mail-height';

const PAGE = '<!doctype html><html><body><p>Ahoj</p></body></html>';
const NEXT_PAGE = `${PAGE}<!-- obrázky -->`;

const heightMessage = (value: number, cause = 'content'): string =>
  JSON.stringify({ type: 'height', value, cause });

function SwitchingView() {
  const [page, setPage] = useState(PAGE);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          setPage(NEXT_PAGE);
        }}
      >
        <Text>Ďalšia stránka</Text>
      </Pressable>
      <HtmlMailView page={page} />
    </>
  );
}

const nextPage = () => fireEvent.press(screen.getByRole('button', { name: 'Ďalšia stránka' }));
const DESIGNED_HTML = [
  '<table width="100%" bgcolor="#ffffff"><tr><td style="color:#202124">Bezpečnostné upozornenie</td></tr>',
  '<tr><td><a href="https://accounts.example/aktivita" style="background-color:#4184f3;color:#ffffff;padding:10px 24px">Skontrolovať aktivitu</a></td></tr></table>',
].join('');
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
    expect(mailWebViewHeight()).toBe(MIN_MAIL_HEIGHT);

    await postFrameMessage(heightMessage(640));
    expect(mailWebViewHeight()).toBe(640);

    await postFrameMessage(heightMessage(300));
    expect(mailWebViewHeight()).toBe(300);

    await postFrameMessage(heightMessage(10_000_000));
    expect(mailWebViewHeight()).toBe(MAX_MAIL_HEIGHT);
  });

  it('ignores invalid frame messages', async () => {
    await renderWithUrls(<HtmlMailView page={PAGE} />);

    await postFrameMessage('not json');
    await postFrameMessage(heightMessage(-5));
    await postFrameMessage(JSON.stringify({ type: 'height', value: '900', cause: 'content' }));
    await postFrameMessage(JSON.stringify({ type: 'height', value: 900 }));
    await postFrameMessage(heightMessage(900, 'scroll'));
    await postFrameMessage(JSON.stringify({ type: 'navigate', value: 900, cause: 'content' }));
    await postFrameMessage(900);

    expect(mailWebViewHeight()).toBe(MIN_MAIL_HEIGHT);
  });

  it('grows fully for equal images and starts over on a new page', async () => {
    await renderWithUrls(<SwitchingView />);

    await postFrameMessage(heightMessage(400));
    await postFrameMessage(heightMessage(432));
    await postFrameMessage(heightMessage(464));
    expect(mailWebViewHeight()).toBe(464);

    await postFrameMessage(heightMessage(900, 'resize'));
    await postFrameMessage(heightMessage(300, 'resize'));
    await postFrameMessage(heightMessage(950, 'resize'));
    await postFrameMessage(heightMessage(120, 'resize'));
    expect(mailWebViewHeight()).toBe(300);
    await postFrameMessage(heightMessage(1000));
    expect(mailWebViewHeight()).toBe(1000);

    await nextPage();
    await postFrameMessage(heightMessage(700));
    expect(mailWebViewHeight()).toBe(700);
  });

  it('stops content reports that flip the height forever and starts over on a new page', async () => {
    await renderWithUrls(<SwitchingView />);

    for (const value of [952, 500, 952, 500, 952, 500, 952, 500]) {
      await postFrameMessage(heightMessage(value));
    }
    expect(mailWebViewHeight()).toBe(952);

    await nextPage();
    await postFrameMessage(heightMessage(640));
    expect(mailWebViewHeight()).toBe(640);
  });

  it('shrinks a normal mail after consent when the new page is shorter', async () => {
    await renderWithUrls(<SwitchingView />);
    await postFrameMessage(heightMessage(640));

    await nextPage();
    await postFrameMessage(heightMessage(500));

    expect(mailWebViewHeight()).toBe(500);
  });

  it('shows remote images only after consent', async () => {
    const { client, message } = await newsletterWith(REMOTE_IMAGE_HTML);
    expect(message).toBeDefined();
    if (message === undefined) {
      return;
    }
    const requests: MailPageRequest[] = [];
    const blocked = await pageOf(client, message, false);
    const remote = await pageOf(client, message, true);
    expect(remote).not.toBe(blocked);

    await renderWithClient(client, <MessageBody message={message} />, {
      ...testServices(client),
      pages: demoMailPages(client, requests),
      urls: new RecordingUrlOpener(),
    });

    expect(await screen.findByText('Obrázky sú skryté')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Zobraziť obrázky' })).toHaveTextContent('Zobraziť');
    expect(mailWebViewHtml()).toBe(blocked);
    expect(requests.map(({ allowRemote }) => allowRemote)).toEqual([false]);

    await fireEvent.press(screen.getByRole('button', { name: 'Zobraziť obrázky' }));

    await waitFor(() => {
      expect(mailWebViewHtml()).toBe(remote);
    });
    expect(requests.map(({ allowRemote }) => allowRemote)).toEqual([false, true]);
    expect(screen.queryByText('Obrázky sú skryté')).toBeNull();
  });

  it('builds a new page when inline parts arrive after the first page', async () => {
    const { client, message } = await newsletterWith(CID_HTML);
    expect(message).toBeDefined();
    if (message === undefined) {
      return;
    }
    const requests: MailPageRequest[] = [];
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

  it('shows a designed mail darkened on the app panel', async () => {
    const { client, message } = await newsletterWith(DESIGNED_HTML);
    expect(message).toBeDefined();
    if (message === undefined) {
      return;
    }
    await renderWithClient(client, <MessageBody message={message} />, {
      ...testServices(client),
      pages: demoMailPages(client),
      urls: new RecordingUrlOpener(),
    });
    await screen.findByTestId('mail-webview');

    const page = mailWebViewHtml();
    expect(page).toContain('<html style="color-scheme:dark!important">');
    expect(page).toContain(`html{margin:0;padding:0;background:${palette.panel};`);
    expect(page).toContain(`bgcolor="${palette.panel}"`);
    expect(page).toContain('background-color:#4184f3;color:#ffffff');
    expect(page).not.toContain('color:#202124');
    expect(page).not.toContain('#f3f4f6');
  });
});
