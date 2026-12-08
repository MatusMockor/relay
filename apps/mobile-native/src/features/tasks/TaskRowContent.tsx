import { subjectOf } from '@relay/client/mobile';
import type { ThreadSummary } from '@relay/shared';
import { StyleSheet, Text, View } from 'react-native';
import { palette } from '../../theme/palette';
import { fontFamily, typography } from '../../theme/typography';
import { AccountDot } from '../inbox/AccountDot';
import type { RowAccount } from '../inbox/row-account';

export interface TaskRowContentProps {
  readonly thread: ThreadSummary;
  readonly sender: string;
  readonly time: string;
  readonly account: RowAccount | null;
}

export function TaskRowContent({ thread, sender, time, account }: TaskRowContentProps) {
  const weight = thread.unread ? styles.unread : null;
  return (
    <View style={styles.body}>
      <Text numberOfLines={2} style={[styles.subject, weight]}>
        {thread.jiraKey === null ? null : <Text style={styles.key}>{`${thread.jiraKey} `}</Text>}
        {subjectOf(thread)}
      </Text>
      <View style={styles.meta}>
        <Text numberOfLines={1} style={styles.sender}>
          {sender}
        </Text>
        {account === null ? null : (
          <View style={styles.account}>
            <AccountDot color={account.color} />
            <Text numberOfLines={1} style={styles.caption}>
              {account.label}
            </Text>
          </View>
        )}
        <Text style={[styles.caption, styles.time]}>{time}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, gap: 4 },
  subject: { ...typography.body, fontSize: 15, color: palette.fg3 },
  key: { fontFamily: fontFamily.medium, color: palette.jiraText },
  unread: { fontFamily: fontFamily.semiBold, color: palette.fg },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sender: { ...typography.caption, flex: 1, color: palette.fg2 },
  account: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '40%' },
  caption: { ...typography.caption, flexShrink: 1, color: palette.muted },
  time: { flexShrink: 0, fontVariant: ['tabular-nums'] },
});
