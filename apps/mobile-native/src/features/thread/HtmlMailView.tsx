import { MAIL_FRAME_SCRIPT } from '@relay/client/mail-html';
import { StyleSheet, View } from 'react-native';
import WebView from 'react-native-webview';
import { useAppServices } from '../../app/app-services';
import { palette } from '../../theme/palette';
import { useMailHeight } from './use-mail-height';
import { useMailNavigation } from './use-mail-navigation';

const ANY_ORIGIN = ['*'];

export interface HtmlMailViewProps {
  readonly page: string;
}

export function HtmlMailView({ page }: HtmlMailViewProps) {
  const { urls } = useAppServices();
  const { webViewKey, onShouldStartLoadWithRequest, onOpenWindow, onContentProcessDidTerminate } =
    useMailNavigation(page, urls);
  const { height, onMessage } = useMailHeight(webViewKey);
  return (
    <View testID="mail-frame" style={styles.frame}>
      <WebView
        key={webViewKey}
        testID="mail-webview"
        source={{ html: page, baseUrl: 'about:blank' }}
        originWhitelist={ANY_ORIGIN}
        onShouldStartLoadWithRequest={onShouldStartLoadWithRequest}
        onOpenWindow={onOpenWindow}
        onContentProcessDidTerminate={onContentProcessDidTerminate}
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
  frame: { overflow: 'hidden', backgroundColor: palette.panel },
  web: { backgroundColor: 'transparent' },
});
