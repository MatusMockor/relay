import { MAIL_FRAME_SCRIPT } from '@relay/client/mail-html';
import { useCallback, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import WebView, { type WebViewProps } from 'react-native-webview';
import { useAppServices } from '../../app/app-services';
import { palette } from '../../theme/palette';
import { decideMailNavigation, openWindowTarget } from './mail-navigation';
import { openExternal } from './open-external';
import { useMailHeight } from './use-mail-height';

type ShouldStartLoad = NonNullable<WebViewProps['onShouldStartLoadWithRequest']>;
type OpenWindow = NonNullable<WebViewProps['onOpenWindow']>;

const ANY_ORIGIN = ['*'];

export interface HtmlMailViewProps {
  readonly page: string;
}

export function HtmlMailView({ page }: HtmlMailViewProps) {
  const { urls } = useAppServices();
  const { height, onLayout, onMessage } = useMailHeight();
  const loadedPage = useRef<string | null>(null);
  const onShouldStartLoadWithRequest = useCallback<ShouldStartLoad>(
    (request) => {
      const decision = decideMailNavigation(request, {
        initialLoaded: loadedPage.current === page,
      });
      if (decision.load) {
        loadedPage.current = page;
      }
      openExternal(urls, decision.open);
      return decision.load;
    },
    [page, urls],
  );
  const onOpenWindow = useCallback<OpenWindow>(
    (event) => {
      openExternal(urls, openWindowTarget(event.nativeEvent.targetUrl));
    },
    [urls],
  );
  return (
    <View onLayout={onLayout} style={styles.frame}>
      <WebView
        testID="mail-webview"
        source={{ html: page, baseUrl: 'about:blank' }}
        originWhitelist={ANY_ORIGIN}
        onShouldStartLoadWithRequest={onShouldStartLoadWithRequest}
        onOpenWindow={onOpenWindow}
        setSupportMultipleWindows
        javaScriptEnabled
        injectedJavaScript={MAIL_FRAME_SCRIPT}
        onMessage={onMessage}
        scrollEnabled={false}
        javaScriptCanOpenWindowsAutomatically={false}
        allowsLinkPreview={false}
        dataDetectorTypes="none"
        allowFileAccess={false}
        allowsInlineMediaPlayback={false}
        mediaPlaybackRequiresUserAction
        cacheEnabled={false}
        incognito
        automaticallyAdjustContentInsets={false}
        contentInsetAdjustmentBehavior="never"
        showsVerticalScrollIndicator={false}
        style={[styles.web, { height }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { overflow: 'hidden' },
  web: { backgroundColor: palette.panel },
});
