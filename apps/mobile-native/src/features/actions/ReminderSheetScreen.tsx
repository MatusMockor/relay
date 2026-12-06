import { subjectWithKeyOf } from '@relay/client/mobile';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { useAppServices } from '../../app/app-services';
import type { RootStackParamList } from '../../navigation/routes';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { PickerSheet } from '../inbox/PickerSheet';
import { ReminderChoiceButton } from './ReminderChoiceButton';
import { reminderChoices } from './reminder-choices';
import { useAppMailActions } from './use-app-mail-actions';
import { useReminderThread } from './use-reminder-thread';

export type ReminderSheetScreenProps = NativeStackScreenProps<RootStackParamList, 'Reminder'>;

export function ReminderSheetScreen({ route, navigation }: ReminderSheetScreenProps) {
  const { now } = useAppServices();
  const [choices] = useState(() => reminderChoices(now()));
  const { thread, missing, latest } = useReminderThread(route.params.threadId);
  const { remind } = useAppMailActions();
  const closed = useRef(false);
  const close = useCallback(() => {
    if (closed.current) {
      return;
    }
    closed.current = true;
    navigation.goBack();
  }, [navigation]);
  useLayoutEffect(() => {
    if (!missing) {
      return;
    }
    close();
  }, [missing, close]);
  if (thread === undefined) {
    return null;
  }
  const pick = (date: Date): void => {
    const current = latest();
    if (current !== undefined) {
      remind(current, date);
    }
    close();
  };
  return (
    <PickerSheet title="Pripomenúť">
      <Text testID="reminder-subject" numberOfLines={2} style={styles.subject}>
        {subjectWithKeyOf(thread)}
      </Text>
      {choices.map((choice) => (
        <ReminderChoiceButton key={choice.label} choice={choice} onPick={pick} />
      ))}
    </PickerSheet>
  );
}

const styles = StyleSheet.create({
  subject: { ...typography.body, color: palette.fg, paddingHorizontal: 20, paddingBottom: 8 },
});
