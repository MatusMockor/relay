import { type NavigationAction, usePreventRemove } from '@react-navigation/native';
import { useEffect } from 'react';
import { Alert } from 'react-native';
import { useAppServices } from '../../app/app-services';
import { isComposedMailClose } from './composer-navigation';
import { isComposerChanged, useComposerSessions } from './composer-sessions';
import { discardJournaled } from './discard-journaled';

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
  const { sends } = useAppServices();
  const discard = (action: NavigationAction): void => {
    const sessions = useComposerSessions.getState();
    const composer = sessions.sessions[sessionId];
    sessions.discard(sessionId);
    navigation.dispatch(action);
    discardJournaled(sends, composer);
  };
  usePreventRemove(changed, ({ data }) => {
    if (isComposedMailClose(data.action)) {
      navigation.dispatch(data.action);
      return;
    }
    useComposerSessions.getState().askDiscard(sessionId);
    Alert.alert(DISCARD_QUESTION, undefined, [
      {
        text: 'Pokračovať v písaní',
        style: 'cancel',
        onPress: () => {
          useComposerSessions.getState().keepWriting(sessionId);
        },
      },
      {
        text: 'Zahodiť',
        style: 'destructive',
        onPress: () => {
          discard(data.action);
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
