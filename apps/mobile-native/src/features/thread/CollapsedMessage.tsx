import type { Message } from '@relay/shared';
import { Pressable, StyleSheet, Text } from 'react-native';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { MessageHeader, messageLabelOf } from './MessageHeader';

export interface CollapsedMessageProps {
  readonly message: Message;
  readonly ownEmails: ReadonlySet<string>;
  readonly now: Date;
  readonly onExpand: () => void;
}

export function CollapsedMessage({ message, ownEmails, now, onExpand }: CollapsedMessageProps) {
  return (
    <Pressable
      testID="collapsed-message"
      accessibilityRole="button"
      accessibilityLabel={messageLabelOf(message, ownEmails, now, message.snippet)}
      accessibilityState={{ expanded: false }}
      onPress={onExpand}
      style={({ pressed }) => [styles.card, pressed ? styles.pressed : null]}
    >
      <MessageHeader message={message} ownEmails={ownEmails} now={now} detail={null} />
      <Text numberOfLines={1} style={styles.snippet}>
        {message.snippet}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    minHeight: 44,
    gap: 4,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 16,
    backgroundColor: palette.panel,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.line,
  },
  pressed: { backgroundColor: palette.raised },
  snippet: { ...typography.caption, color: palette.fg3 },
});
