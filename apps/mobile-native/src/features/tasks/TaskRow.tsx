import { rowTimeOf, subjectWithKeyOf } from '@relay/client/mobile';
import type { ThreadSummary } from '@relay/shared';
import { memo } from 'react';
import { type AccessibilityActionInfo, Pressable, StyleSheet, View } from 'react-native';
import { palette } from '../../theme/palette';
import type { RowAccount } from '../inbox/row-account';
import { rowSenderOf } from '../inbox/row-sender';
import { rowLabel } from '../inbox/ThreadRow';
import { TaskRowContent } from './TaskRowContent';

export interface TaskRowProps {
  readonly thread: ThreadSummary;
  readonly now: Date;
  readonly account: RowAccount | null;
  readonly busy: boolean;
  readonly onOpen: (thread: ThreadSummary) => void;
  readonly onComplete: (thread: ThreadSummary) => void;
}

const COMPLETE = 'Dokončiť úlohy';
const COMPLETE_ACTIONS: readonly AccessibilityActionInfo[] = [
  { name: 'complete', label: COMPLETE },
];

function TaskRowButtons({ thread, now, account, busy, onOpen, onComplete }: TaskRowProps) {
  const sender = rowSenderOf(thread);
  const time = rowTimeOf(thread, null, now);
  const label = rowLabel([
    thread.unread ? 'Neprečítané' : null,
    subjectWithKeyOf(thread),
    sender,
    time.spoken,
    account === null ? null : `účet ${account.label}`,
  ]);
  const complete = (): void => {
    onComplete(thread);
  };
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${COMPLETE}: ${label}`}
        accessibilityState={{ disabled: busy }}
        disabled={busy}
        onPress={complete}
        style={({ pressed }) => [styles.check, pressed ? styles.pressed : null]}
      >
        <View style={[styles.box, busy ? styles.boxBusy : null]} />
      </Pressable>
      <Pressable
        testID="task-row"
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityActions={COMPLETE_ACTIONS}
        onAccessibilityAction={({ nativeEvent }) => {
          if (nativeEvent.actionName !== 'complete' || busy) {
            return;
          }
          complete();
        }}
        onPress={() => {
          onOpen(thread);
        }}
        style={({ pressed }) => [styles.open, pressed ? styles.pressed : null]}
      >
        <TaskRowContent thread={thread} sender={sender} time={time.text} account={account} />
      </Pressable>
    </View>
  );
}

export const TaskRow = memo(TaskRowButtons);

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'stretch',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: palette.line,
  },
  check: { width: 56, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  box: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: palette.muted },
  boxBusy: { borderColor: palette.accent, backgroundColor: palette.accent },
  open: { flex: 1, minHeight: 64, paddingVertical: 12, paddingRight: 20 },
  pressed: { backgroundColor: palette.raised },
});
