import { recipientsLabel } from '@relay/client/mobile';
import type { Message } from '@relay/shared';
import { Pressable, StyleSheet, View } from 'react-native';
import { palette } from '../../theme/palette';
import { AttachmentList } from './AttachmentList';
import { MessageBody } from './MessageBody';
import { MessageHeader, messageLabelOf } from './MessageHeader';

export interface MessageCardProps {
  readonly message: Message;
  readonly ownEmails: ReadonlySet<string>;
  readonly now: Date;
  readonly onCollapse?: () => void;
}

export function MessageCard({ message, ownEmails, now, onCollapse }: MessageCardProps) {
  const detail = recipientsLabel(message, ownEmails);
  const header = (
    <MessageHeader message={message} ownEmails={ownEmails} now={now} detail={detail} />
  );
  return (
    <View style={styles.card} testID="message-card">
      {onCollapse === undefined ? (
        <View
          accessible
          accessibilityRole="header"
          accessibilityLabel={messageLabelOf(message, ownEmails, now, detail)}
        >
          {header}
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={messageLabelOf(message, ownEmails, now, detail)}
          accessibilityState={{ expanded: true }}
          onPress={onCollapse}
          style={styles.toggle}
        >
          {header}
        </Pressable>
      )}
      <MessageBody message={message} />
      <AttachmentList attachments={message.attachments} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 14,
    padding: 16,
    borderRadius: 16,
    backgroundColor: palette.panel,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.line,
  },
  toggle: { minHeight: 44 },
});
