import { listTimeLabel } from '@relay/client';
import type { ThreadSummary } from '@relay/shared';
import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { palette } from '../../theme/palette';
import { fontFamily, typography } from '../../theme/typography';

export interface ThreadRowProps {
  readonly thread: ThreadSummary;
  readonly now: Date;
}

const NO_SUBJECT = '(bez predmetu)';

const UNKNOWN_SENDER = 'Neznámy odosielateľ';

const senderOf = (thread: ThreadSummary): string => {
  const sender = thread.lastSender ?? thread.participants[0];
  if (sender === undefined) {
    return UNKNOWN_SENDER;
  }
  const name = sender.name?.trim() ?? '';
  return name === '' ? sender.email : name;
};

const subjectOf = (thread: ThreadSummary): string =>
  thread.subject.trim() === '' ? NO_SUBJECT : thread.subject;

const spokenLabel = (sender: string, subject: string, time: string, unread: boolean): string =>
  [unread ? 'Neprečítané' : null, subject, `od ${sender}`, time]
    .filter((part) => part !== null)
    .join(', ');

function ThreadRowContent({ thread, now }: ThreadRowProps) {
  const sender = senderOf(thread);
  const subject = subjectOf(thread);
  const time = listTimeLabel(thread.lastMessageAt, now);
  const weight = thread.unread ? styles.unread : null;
  return (
    <View
      testID="thread-row"
      accessible
      accessibilityLabel={spokenLabel(sender, subject, time, thread.unread)}
      style={styles.row}
    >
      <View style={styles.dotSlot}>{thread.unread ? <View style={styles.dot} /> : null}</View>
      <View style={styles.body}>
        <View style={styles.topLine}>
          <Text numberOfLines={1} style={[styles.sender, weight]}>
            {sender}
          </Text>
          <Text style={[styles.time, thread.unread ? styles.unreadTime : null]}>{time}</Text>
        </View>
        <Text numberOfLines={1} style={[styles.subject, weight]}>
          {subject}
        </Text>
      </View>
    </View>
  );
}

export const ThreadRow = memo(ThreadRowContent);

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    minHeight: 64,
    paddingVertical: 12,
    paddingRight: 20,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: palette.line,
  },
  dotSlot: { width: 22, alignItems: 'center', paddingTop: 8 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: palette.accent },
  body: { flex: 1, gap: 2 },
  topLine: { flexDirection: 'row', alignItems: 'baseline', gap: 12 },
  sender: { ...typography.label, flex: 1, color: palette.fg2 },
  subject: { ...typography.body, fontSize: 15, color: palette.fg3 },
  unread: { fontFamily: fontFamily.semiBold, color: palette.fg },
  time: { ...typography.caption, color: palette.muted },
  unreadTime: { color: palette.accent },
});
