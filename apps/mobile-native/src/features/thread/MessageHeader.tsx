import { messageTimeLabel } from '@relay/client';
import { isOwnMessage, senderLabel } from '@relay/client/mobile';
import type { Message } from '@relay/shared';
import { StyleSheet, Text, View } from 'react-native';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';

export interface MessageHeaderProps {
  readonly message: Message;
  readonly ownEmails: ReadonlySet<string>;
  readonly now: Date;
  readonly detail: string | null;
}

const messageNameOf = (message: Message, ownEmails: ReadonlySet<string>): string =>
  isOwnMessage(message, ownEmails)
    ? 'Tvoja správa'
    : `Správa od ${senderLabel(message, ownEmails)}`;

export const messageLabelOf = (
  message: Message,
  ownEmails: ReadonlySet<string>,
  now: Date,
  detail: string | null,
): string =>
  [messageNameOf(message, ownEmails), detail, messageTimeLabel(message.date, now)]
    .filter((part) => part !== null && part !== '')
    .join(', ');

export function MessageHeader({ message, ownEmails, now, detail }: MessageHeaderProps) {
  return (
    <View style={styles.header}>
      <View style={styles.who}>
        <Text numberOfLines={1} style={styles.sender}>
          {senderLabel(message, ownEmails)}
        </Text>
        {detail === null ? null : (
          <Text numberOfLines={1} style={styles.detail}>
            {detail}
          </Text>
        )}
      </View>
      <Text style={styles.time}>{messageTimeLabel(message.date, now)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  who: { flex: 1, gap: 2 },
  sender: { ...typography.label, color: palette.fg },
  detail: { ...typography.caption, color: palette.muted },
  time: { ...typography.caption, color: palette.muted },
});
