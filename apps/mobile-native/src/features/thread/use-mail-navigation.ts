import type { UrlOpener } from '@relay/local-runtime';
import { useCallback, useRef, useState } from 'react';
import type { WebViewProps } from 'react-native-webview';
import { decideMailNavigation } from './mail-navigation';
import { readNavigationRequest, readOpenWindowTarget } from './mail-webview-events';
import { openExternal } from './open-external';

type ShouldStartLoad = NonNullable<WebViewProps['onShouldStartLoadWithRequest']>;
type OpenWindow = NonNullable<WebViewProps['onOpenWindow']>;

export const MAX_WEBVIEW_RESTARTS = 2;

interface WebViewGeneration {
  readonly page: string;
  readonly generation: number;
  readonly restarts: number;
}

const useWebViewGeneration = (page: string) => {
  const [current, setCurrent] = useState<WebViewGeneration>({ page, generation: 0, restarts: 0 });
  if (current.page !== page) {
    setCurrent({ page, generation: current.generation + 1, restarts: 0 });
  }
  const restart = useCallback(() => {
    setCurrent((state) =>
      state.restarts >= MAX_WEBVIEW_RESTARTS ? state : { ...state, restarts: state.restarts + 1 },
    );
  }, []);
  return { key: `${String(current.generation)}-${String(current.restarts)}`, restart };
};

export const useMailNavigation = (page: string, urls: UrlOpener) => {
  const loaded = useRef(new Set<string>());
  const { key, restart } = useWebViewGeneration(page);
  const onShouldStartLoadWithRequest = useCallback<ShouldStartLoad>(
    (event) => {
      const request = readNavigationRequest(event);
      if (request === null) {
        return false;
      }
      const decision = decideMailNavigation(request, { initialLoaded: loaded.current.has(key) });
      if (decision.load) {
        loaded.current.add(key);
      }
      openExternal(urls, decision.open);
      return decision.load;
    },
    [key, urls],
  );
  const onOpenWindow = useCallback<OpenWindow>(
    (event) => {
      openExternal(urls, readOpenWindowTarget(event.nativeEvent));
    },
    [urls],
  );
  return {
    webViewKey: key,
    onShouldStartLoadWithRequest,
    onOpenWindow,
    onContentProcessDidTerminate: restart,
  };
};
