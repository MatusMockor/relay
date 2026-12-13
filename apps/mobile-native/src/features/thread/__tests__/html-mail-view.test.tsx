import { MAIL_FRAME_SCRIPT } from '@relay/client/mail-html';
import { fireEvent, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { Linking, Pressable, Text } from 'react-native';
import { palette } from '../../../theme/palette';
import {
  mailFrameBackground,
  mailWebViewBackground,
  mailWebViewHtml,
  mailWebViewProps,
  requestLoad,
  requestWindow,
  sendLoadEvent,
  sendWindowEvent,
  terminateContentProcess,
} from '../../../../test/support/mail-webview-driver';
import { renderWithUrls } from '../../../../test/support/mail-view-harness';
import { nativeLoadDecisions } from '../../../../test/support/webview-native';
import { HtmlMailView } from '../HtmlMailView';

const PAGE = '<!doctype html><html><body><p>Ahoj</p></body></html>';
const NEXT_PAGE = `${PAGE}<!-- obrázky -->`;
const INITIAL = { url: 'about:blank', navigationType: 'other' };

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

const loadDecisions = (): boolean[] => nativeLoadDecisions.map(({ shouldStart }) => shouldStart);

const openURL = jest.spyOn(Linking, 'openURL');
const canOpenURL = jest.spyOn(Linking, 'canOpenURL');

describe('HtmlMailView navigation', () => {
  beforeEach(() => {
    openURL.mockClear();
    canOpenURL.mockClear();
  });

  it('passes the hardened WebView settings', async () => {
    const urls = await renderWithUrls(<HtmlMailView page={PAGE} />);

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
    expect(mailWebViewBackground()).toBe('transparent');
    expect(mailFrameBackground()).toBe(palette.panel);
    const lock = await requestLoad({ url: 'relay://x', navigationType: 'click' });
    expect(nativeLoadDecisions).toEqual([{ shouldStart: false, lockIdentifier: lock }]);
    expect(canOpenURL).not.toHaveBeenCalled();
    expect(openURL).not.toHaveBeenCalled();
    expect(urls.opened).toEqual([]);
  });

  it('opens a clicked link only after the check', async () => {
    const urls = await renderWithUrls(<HtmlMailView page={PAGE} />);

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

  it('routes a link without a target frame to the window check like native', async () => {
    const urls = await renderWithUrls(<HtmlMailView page={PAGE} />);

    await requestLoad({ url: 'https://a.example', navigationType: 'click', hasTargetFrame: false });
    await requestLoad({ url: 'relay://x', navigationType: 'click', hasTargetFrame: false });

    expect(urls.opened).toEqual(['https://a.example']);
    expect(nativeLoadDecisions).toEqual([]);
    expect(openURL).not.toHaveBeenCalled();
  });

  it('opens a new-window request only after the check', async () => {
    const urls = await renderWithUrls(<HtmlMailView page={PAGE} />);

    await requestWindow('https://a.example');
    await requestWindow('relay://x');

    expect(urls.opened).toEqual(['https://a.example']);
    expect(openURL).not.toHaveBeenCalled();
  });

  it('refuses malformed navigation and new-window events', async () => {
    const urls = await renderWithUrls(<HtmlMailView page={PAGE} />);

    await sendLoadEvent({ url: 'https://a.example', navigationType: 'click', isTopFrame: 'yes' });
    await sendLoadEvent({ url: 42, navigationType: 'click', isTopFrame: true });
    await sendLoadEvent({ url: 'about:blank', navigationType: 'other' });
    await sendWindowEvent({ targetUrl: ['https://a.example'] });
    await sendWindowEvent({});

    expect(loadDecisions()).toEqual([false, false, false]);
    expect(urls.opened).toEqual([]);
  });

  it('loads the initial document of each page only once', async () => {
    await renderWithUrls(<SwitchingView />);

    await requestLoad(INITIAL);
    await requestLoad(INITIAL);
    expect(loadDecisions()).toEqual([true, false]);

    await fireEvent.press(screen.getByRole('button', { name: 'Ďalšia stránka' }));
    expect(mailWebViewHtml()).toBe(NEXT_PAGE);
    await requestLoad(INITIAL);
    await requestLoad(INITIAL);
    expect(loadDecisions()).toEqual([true, false, true, false]);
  });

  it('gives a new page a fresh WebView with its own initial load', async () => {
    await renderWithUrls(<SwitchingView />);
    await requestLoad(INITIAL);
    const blocked = screen.getByTestId('mail-webview');

    await fireEvent.press(screen.getByRole('button', { name: 'Ďalšia stránka' }));

    expect(screen.getByTestId('mail-webview')).not.toBe(blocked);
    await requestLoad(INITIAL);
    expect(loadDecisions()).toEqual([true, true]);
  });

  it('remounts the WebView after its content process ends, at most twice per page', async () => {
    await renderWithUrls(<HtmlMailView page={PAGE} />);
    const first = screen.getByTestId('mail-webview');

    await requestLoad(INITIAL);
    await terminateContentProcess();
    expect(screen.getByTestId('mail-webview')).not.toBe(first);
    await requestLoad(INITIAL);
    await terminateContentProcess();
    await requestLoad(INITIAL);
    await terminateContentProcess();
    await requestLoad(INITIAL);

    expect(loadDecisions()).toEqual([true, true, true, false]);
  });
});
