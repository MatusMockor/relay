import { createFrameHeightSettler } from '@relay/client/mail-html';
import { useCallback, useRef, useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import type { WebViewMessageEvent } from 'react-native-webview';
import { readMailFrameMessage } from './mail-frame-message';

export const MIN_MAIL_HEIGHT = 80;
export const MAX_MAIL_HEIGHT = 50_000;

const clampHeight = (height: number): number =>
  Math.min(MAX_MAIL_HEIGHT, Math.max(MIN_MAIL_HEIGHT, height));

export const useMailHeight = () => {
  const [height, setHeight] = useState(MIN_MAIL_HEIGHT);
  const [settle] = useState(createFrameHeightSettler);
  const width = useRef(Number.NaN);
  const onLayout = useCallback((event: LayoutChangeEvent) => {
    width.current = event.nativeEvent.layout.width;
  }, []);
  const onMessage = useCallback(
    (event: WebViewMessageEvent) => {
      const message = readMailFrameMessage(event.nativeEvent.data);
      if (message === null) {
        return;
      }
      setHeight(clampHeight(settle(width.current, message.value)));
    },
    [settle],
  );
  return { height, onLayout, onMessage };
};
