import { subjectOf } from '@relay/client/mobile';
import type { ThreadSummary } from '@relay/shared';
import { StyleSheet, Text, View } from 'react-native';
import { palette } from '../../theme/palette';
import { fontFamily, typography } from '../../theme/typography';
import { AccountDot } from './AccountDot';
import type { RowAccount } from './row-account';

export interface ThreadRowContentProps {
  readonly thread: ThreadSummary;
  readonly sender: string;
  readonly time: string;
  readonly account: RowAccount | null;
}

function RowAccountTag({ account }: { readonly account: RowAccount }) {
  return (
    <View style={styles.account}>
      <AccountDot color={account.color} />
      <Text numberOfLines={1} style={styles.accountLabel}>
        {account.label}
      </Text>
    </View>
  );
}

export function ThreadRowContent({ thread, sender, time, account }: ThreadRowContentProps) {
  const weight = thread.unread ? styles.unread : null;
  return (
    <>
      <View style={styles.dotSlot}>{thread.unread ? <View style={styles.dot} /> : null}</View>
      <View style={styles.body}>
        <View style={styles.topLine}>
          <Text numberOfLines={1} style={[styles.sender, weight]}>
            {sender}
          </Text>
          {account === null ? null : <RowAccountTag account={account} />}
          <Text style={[styles.time, thread.unread ? styles.unreadTime : null]}>{time}</Text>
        </View>
        <Text numberOfLines={1} style={[styles.subject, weight]}>
          {thread.jiraKey === null ? null : <Text style={styles.key}>{`${thread.jiraKey} `}</Text>}
          {subjectOf(thread)}
        </Text>
        {thread.snippet === '' ? null : (
          <Text numberOfLines={1} style={styles.snippet}>
            {thread.snippet}
          </Text>
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  dotSlot: { width: 22, alignItems: 'center', paddingTop: 8 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: palette.accent },
  body: { flex: 1, gap: 2 },
  topLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sender: { ...typography.label, flex: 1, color: palette.fg2 },
  account: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '40%' },
  accountLabel: { ...typography.caption, flexShrink: 1, color: palette.muted },
  subject: { ...typography.body, fontSize: 15, color: palette.fg3 },
  key: { fontFamily: fontFamily.medium, color: palette.jiraText },
  snippet: { ...typography.caption, fontSize: 14, lineHeight: 20, color: palette.muted },
  unread: { fontFamily: fontFamily.semiBold, color: palette.fg },
  time: { ...typography.caption, color: palette.muted, fontVariant: ['tabular-nums'] },
  unreadTime: { color: palette.accent },
});
