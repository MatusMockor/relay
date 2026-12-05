import type { MailClient } from '@relay/client';
import { createDemoMailClient } from '@relay/client/demo';
import { MAIL_FRAME_SCRIPT } from '@relay/client/mail-html';
import type { MobileRequest } from '@relay/mobile-core';
import type { Message } from '@relay/shared';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { useState } from 'react';
import { Linking, Pressable, Text } from 'react-native';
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
  mailWebViewProps,
  postFrameMessage,
  requestLoad,
  requestWindow,
} from '../../../../test/support/mail-webview-driver';
import { RecordingUrlOpener } from '../../../../test/support/recording-url-opener';
import { renderWithClient } from '../../../../test/support/render-app';
import { nativeLoadDecisions } from '../../../../test/support/webview-native';
import { HtmlMailView } from '../HtmlMailView';
import { MessageBody } from '../MessageBody';
import { mailPageRequest } from '../use-mail-page';
import { MAX_MAIL_HEIGHT, MIN_MAIL_HEIGHT } from '../use-mail-height';

const PAGE = '<!doctype html><html><body><p>Ahoj</p></body></html>';
const NEXT_PAGE = `${PAGE}<!-- obrázky -->`;

const renderView = async (page: string = PAGE) => {
  const client = createDemoMailClient();
  const urls = new RecordingUrlOpener();
  await renderWithClient(client, <HtmlMailView page={page} />, {
    pages: demoMailPages(client),
    urls,
  });
  return urls;
};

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

const pageOf = async (
  client: MailClient,
  message: Message,
  allowRemote: boolean,
): Promise<string> => {
  const result = await demoMailPages(client).page(mailPageRequest(message, allowRemote));
  expect(result.status).toBe('ready');
  return result.status === 'ready' ? result.page : '';
};

const openURL = jest.spyOn(Linking, 'openURL');
const canOpenURL = jest.spyOn(Linking, 'canOpenURL');

describe('HtmlMailView', () => {
  beforeEach(() => {
    openURL.mockClear();
    canOpenURL.mockClear();
  });

  it('passes the hardened WebView settings', async () => {
    const urls = await renderView();

    expect(mailWebViewProps()).toMatchObject({
      newSource: { html: PAGE, baseUrl: 'about:blank' },
      setSupportMultipleWindows: true,
      javaScriptEnabled: true,
      injectedJavaScript: MAIL_FRAME_SCRIPT,
      messagingEnabled: true,
      hasOnOpenWindowEvent: true,
      scrollEnabled: false,
      javaScriptCanOpenWindowsAutomatically: false,
      allowsLinkPreview: false,
      dataDetectorTypes: ['none'],
      allowFileAccess: false,
      allowsInlineMediaPlayback: false,
      mediaPlaybackRequiresUserAction: true,
      cacheEnabled: false,
      incognito: true,
    });
    const lock = await requestLoad({ url: 'relay://x', navigationType: 'click' });
    expect(nativeLoadDecisions).toEqual([{ shouldStart: false, lockIdentifier: lock }]);
    expect(canOpenURL).not.toHaveBeenCalled();
    expect(openURL).not.toHaveBeenCalled();
    expect(urls.opened).toEqual([]);
  });

  it('opens a clicked link only after the check', async () => {
    const urls = await renderView();

    const link = await requestLoad({ url: 'https://a.example', navigationType: 'click' });
    expect(urls.opened).toEqual(['https://a.example']);

    const script = await requestLoad({ url: 'javascript:alert(1)', navigationType: 'click' });
    expect(urls.opened).toEqual(['https://a.example']);
    expect(nativeLoadDecisions).toEqual([
      { shouldStart: false, lockIdentifier: link },
      { shouldStart: false, lockIdentifier: script },
    ]);
    expect(openURL).not.toHaveBeenCalled();
  });

  it('loads the initial document of each page only once', async () => {
    await renderWithClient(createDemoMailClient(), <SwitchingView />);
    const initial = { url: 'about:blank', navigationType: 'other' };

    await requestLoad(initial);
    await requestLoad(initial);
    expect(nativeLoadDecisions.map(({ shouldStart }) => shouldStart)).toEqual([true, false]);

    await fireEvent.press(screen.getByRole('button', { name: 'Ďalšia stránka' }));
    expect(mailWebViewHtml()).toBe(NEXT_PAGE);
    await requestLoad(initial);
    expect(nativeLoadDecisions.map(({ shouldStart }) => shouldStart)).toEqual([true, false, true]);
  });

  it('opens a new-window request only after the check', async () => {
    const urls = await renderView();

    await requestWindow('https://a.example');
    await requestWindow('relay://x');

    expect(urls.opened).toEqual(['https://a.example']);
    expect(openURL).not.toHaveBeenCalled();
  });

  it('sets the height from a valid frame message', async () => {
    await renderView();
    expect(mailWebViewHeight()).toBe(MIN_MAIL_HEIGHT);

    await postFrameMessage(JSON.stringify({ type: 'height', value: 640 }));
    expect(mailWebViewHeight()).toBe(640);

    await postFrameMessage(JSON.stringify({ type: 'height', value: 10_000_000 }));
    expect(mailWebViewHeight()).toBe(MAX_MAIL_HEIGHT);
  });

  it('ignores invalid frame messages', async () => {
    await renderView();

    await postFrameMessage('not json');
    await postFrameMessage(JSON.stringify({ type: 'height', value: -5 }));
    await postFrameMessage(JSON.stringify({ type: 'height', value: '900' }));
    await postFrameMessage(JSON.stringify({ type: 'navigate', value: 900 }));
    await postFrameMessage(900);

    expect(mailWebViewHeight()).toBe(MIN_MAIL_HEIGHT);
  });

  it('shows remote images only after consent', async () => {
    const client = demoClientWith((state) => {
      patchLastMessage(state, NEWSLETTER_SUBJECT, { htmlBody: REMOTE_IMAGE_HTML });
    });
    const message = await lastMessageOf(client, NEWSLETTER_SUBJECT);
    expect(message).toBeDefined();
    if (message === undefined) {
      return;
    }
    const requests: MobileRequest[] = [];
    const blocked = await pageOf(client, message, false);
    const remote = await pageOf(client, message, true);
    expect(remote).not.toBe(blocked);

    await renderWithClient(client, <MessageBody message={message} />, {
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
});
