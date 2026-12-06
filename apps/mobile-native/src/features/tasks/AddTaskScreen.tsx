import { subjectWithKeyOf } from '@relay/client/mobile';
import { useThreadDetail } from '@relay/client/react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { RootStackParamList } from '../../navigation/routes';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { Button } from '../../ui/Button';
import { TextField } from '../../ui/TextField';
import { PriorityChoice } from './PriorityChoice';
import { useAddTask } from './use-add-task';

export type AddTaskScreenProps = NativeStackScreenProps<RootStackParamList, 'AddTask'>;

export function AddTaskScreen({ route }: AddTaskScreenProps) {
  const { threadId } = route.params;
  const thread = useThreadDetail(threadId).data?.thread;
  const task = useAddTask(threadId);
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={styles.sheet}
      contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}
      keyboardShouldPersistTaps="handled"
      bounces={false}
    >
      <Text accessibilityRole="header" style={styles.title}>
        Pridať úlohu
      </Text>
      <View style={styles.field}>
        <TextField
          label="Názov"
          value={task.title}
          onChangeText={task.setTitle}
          placeholder={thread === undefined ? undefined : subjectWithKeyOf(thread)}
          autoCapitalize="sentences"
          returnKeyType="done"
          onSubmitEditing={() => void task.submit()}
        />
      </View>
      <PriorityChoice priority={task.priority} onChange={task.setPriority} />
      <View style={styles.actions}>
        {task.error === null ? null : <Text style={styles.error}>{task.error}</Text>}
        <Button label="Pridať" busy={task.busy} onPress={() => void task.submit()} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  sheet: { backgroundColor: palette.panel },
  title: {
    ...typography.label,
    color: palette.muted,
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 8,
  },
  field: { paddingHorizontal: 20, paddingBottom: 12 },
  actions: { gap: 12, paddingHorizontal: 20, paddingTop: 16 },
  error: { ...typography.caption, color: palette.bad },
});
