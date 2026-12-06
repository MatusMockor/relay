import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback, useRef } from 'react';
import type { RootStackParamList } from '../../navigation/routes';

type ReminderNavigation = NativeStackScreenProps<RootStackParamList, 'Reminder'>['navigation'];

export type ReminderOrigin = RootStackParamList['Reminder']['from'];

export interface ReminderExit {
  readonly close: () => void;
  readonly closeAfterPick: () => void;
}

const SHEET_AND_THREAD = 2;

export const useReminderExit = (
  navigation: ReminderNavigation,
  from: ReminderOrigin,
): ReminderExit => {
  const closed = useRef(false);
  const exit = useCallback(
    (leaveThread: boolean) => {
      if (closed.current) {
        return;
      }
      closed.current = true;
      const { routes, index } = navigation.getState();
      if (leaveThread && routes[index - 1]?.name === 'Thread') {
        navigation.pop(SHEET_AND_THREAD);
        return;
      }
      navigation.goBack();
    },
    [navigation],
  );
  const close = useCallback(() => {
    exit(false);
  }, [exit]);
  const closeAfterPick = useCallback(() => {
    exit(from === 'thread');
  }, [exit, from]);
  return { close, closeAfterPick };
};
