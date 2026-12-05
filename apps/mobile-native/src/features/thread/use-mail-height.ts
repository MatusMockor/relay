import { useCallback, useState } from 'react';
import type { WebViewMessageEvent } from 'react-native-webview';
import { readMailFrameMessage } from './mail-frame-message';
import {
  INITIAL_MAIL_HEIGHT_STATE,
  type MailHeightState,
  restartMailHeight,
  settleMailHeight,
} from './mail-height-settler';

export const MIN_MAIL_HEIGHT = INITIAL_MAIL_HEIGHT_STATE.height;
export const MAX_MAIL_HEIGHT = 50_000;

interface GenerationHeight extends MailHeightState {
  readonly generation: string;
}

const clampHeight = (height: number): number =>
  Math.min(MAX_MAIL_HEIGHT, Math.max(MIN_MAIL_HEIGHT, height));

export const useMailHeight = (generation: string) => {
  const [state, setState] = useState<GenerationHeight>({
    generation,
    ...INITIAL_MAIL_HEIGHT_STATE,
  });
  if (state.generation !== generation) {
    setState({ generation, ...restartMailHeight(state.height) });
  }
  const onMessage = useCallback((event: WebViewMessageEvent) => {
    const message = readMailFrameMessage(event.nativeEvent.data);
    if (message === null) {
      return;
    }
    setState((current) => ({
      ...current,
      ...settleMailHeight(current, { value: clampHeight(message.value), cause: message.cause }),
    }));
  }, []);
  return { height: state.height, onMessage };
};
