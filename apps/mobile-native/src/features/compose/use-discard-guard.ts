import { type NavigationAction, usePreventRemove } from '@react-navigation/native';
import { useEffect } from 'react';
import { Alert } from 'react-native';
import { isComposedMailClose } from './composer-navigation';
import { isComposerChanged, useComposerSessions } from './composer-sessions';

export const DISCARD_QUESTION = 'Zahodiť rozpísaný mail?';

interface Dispatcher {
  readonly dispatch: (action: NavigationAction) => void;
}

export const useDiscardGuard = (sessionId: string, navigation: Dispatcher): void => {
  const changed = useComposerSessions((state) => {
    const composer = state.sessions[sessionId];
    return composer !== undefined && isComposerChanged(composer);
  });
  const close = useComposerSessions((state) => state.close);
  usePreventRemove(changed, ({ data }) => {
    if (isComposedMailClose(data.action)) {
      navigation.dispatch(data.action);
      return;
    }
    Alert.alert(DISCARD_QUESTION, undefined, [
      { text: 'Pokračovať v písaní', style: 'cancel' },
      {
        text: 'Zahodiť',
        style: 'destructive',
        onPress: () => {
          navigation.dispatch(data.action);
        },
      },
    ]);
  });
  useEffect(
    () => () => {
      close(sessionId);
    },
    [close, sessionId],
  );
};
