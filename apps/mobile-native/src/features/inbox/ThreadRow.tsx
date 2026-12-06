import { type MailView, rowTimeOf, subjectWithKeyOf, type SwipeResult } from '@relay/client/mobile';
import type { ThreadId, ThreadSummary } from '@relay/shared';
import { memo } from 'react';
import {
  type AccessibilityActionEvent,
  type AccessibilityActionInfo,
  Pressable,
  StyleSheet,
} from 'react-native';
import { palette } from '../../theme/palette';
import type { RowAccount } from './row-account';
import { rowSenderOf } from './row-sender';
import { ThreadRowContent } from './ThreadRowContent';

export interface ThreadRowProps {
  readonly thread: ThreadSummary;
  readonly now: Date;
  readonly view?: MailView | null;
  readonly account?: RowAccount | null;
  readonly onOpen?: (threadId: ThreadId) => void;
  readonly onSwipeAction?: (result: SwipeResult) => void;
}

const OPEN_ACTIONS: readonly AccessibilityActionInfo[] = [{ name: 'activate' }];
const SWIPE_ACTIONS: readonly AccessibilityActionInfo[] = [
  ...OPEN_ACTIONS,
  { name: 'done', label: 'Hotovo' },
  { name: 'remind', label: 'Pripomenúť' },
];

export const rowLabel = (parts: readonly (string | null)[]): string =>
  parts.filter((part) => part !== null).join(', ');

function ThreadRowButton({
  thread,
  now,
  view = null,
  account = null,
  onOpen,
  onSwipeAction,
}: ThreadRowProps) {
  const sender = rowSenderOf(thread);
  const time = rowTimeOf(thread, view, now);
  const label = rowLabel([
    thread.unread ? 'Neprečítané' : null,
    sender,
    subjectWithKeyOf(thread),
    time.spoken,
    account === null ? null : `účet ${account.label}`,
  ]);
  const open = (): void => {
    onOpen?.(thread.id);
  };
  const runAction = ({ nativeEvent: { actionName } }: AccessibilityActionEvent): void => {
    if (actionName === 'activate') {
      open();
      return;
    }
    if (onSwipeAction === undefined || (actionName !== 'done' && actionName !== 'remind')) {
      return;
    }
    onSwipeAction(actionName);
  };
  return (
    <Pressable
      testID="thread-row"
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityActions={onSwipeAction === undefined ? OPEN_ACTIONS : SWIPE_ACTIONS}
      onAccessibilityAction={runAction}
      onPress={open}
      style={({ pressed }) => [styles.row, pressed ? styles.pressed : null]}
    >
      <ThreadRowContent thread={thread} sender={sender} time={time.text} account={account} />
    </Pressable>
  );
}

export const ThreadRow = memo(ThreadRowButton);

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    minHeight: 64,
    paddingVertical: 12,
    paddingRight: 20,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: palette.line,
  },
  pressed: { backgroundColor: palette.raised },
});
