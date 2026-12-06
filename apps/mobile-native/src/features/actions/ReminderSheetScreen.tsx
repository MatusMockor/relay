import { subjectWithKeyOf } from '@relay/client/mobile';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useLayoutEffect } from 'react';
import { StyleSheet, Text } from 'react-native';
import { useAppServices } from '../../app/app-services';
import type { RootStackParamList } from '../../navigation/routes';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { PickerSheet } from '../inbox/PickerSheet';
import { ReminderChoiceButton } from './ReminderChoiceButton';
import { ReminderLoadFailed } from './ReminderLoadFailed';
import { useReminderChoices } from './use-reminder-choices';
import { useReminderExit } from './use-reminder-exit';
import { useReminderPick } from './use-reminder-pick';
import { useReminderThread } from './use-reminder-thread';

export type ReminderSheetScreenProps = NativeStackScreenProps<RootStackParamList, 'Reminder'>;

const TITLE = 'Pripomenúť';

export function ReminderSheetScreen({ route, navigation }: ReminderSheetScreenProps) {
  const { now } = useAppServices();
  const choices = useReminderChoices(now);
  const reminder = useReminderThread(route.params.threadId);
  const exit = useReminderExit(navigation, route.params.from);
  const pick = useReminderPick(route.params.threadId, exit);
  const { close } = exit;
  const missing = reminder.kind === 'missing';
  useLayoutEffect(() => {
    if (!missing) {
      return;
    }
    close();
  }, [missing, close]);
  if (reminder.kind === 'failed') {
    return (
      <PickerSheet title={TITLE}>
        <ReminderLoadFailed onRetry={reminder.retry} />
      </PickerSheet>
    );
  }
  if (reminder.kind !== 'ready') {
    return null;
  }
  return (
    <PickerSheet title={TITLE}>
      <Text testID="reminder-subject" numberOfLines={2} style={styles.subject}>
        {subjectWithKeyOf(reminder.thread)}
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
