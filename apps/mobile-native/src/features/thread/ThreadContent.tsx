import { messageCountLabel, subjectWithKeyOf } from '@relay/client/mobile';
import { useOpenMessages, useOwnEmails } from '@relay/client/react';
import type { ThreadDetail } from '@relay/shared';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { useWallClock } from '../inbox/use-wall-clock';
import { CollapsedMessage } from './CollapsedMessage';
import { MessageCard } from './MessageCard';

export interface ThreadContentProps {
  readonly detail: ThreadDetail;
  readonly aboveBar: boolean;
}

export function ThreadContent({ detail, aboveBar }: ThreadContentProps) {
  const { thread, messages } = detail;
  const { emails } = useOwnEmails();
  const { isOpen, toggle } = useOpenMessages(messages);
  const now = useWallClock();
  const insets = useSafeAreaInsets();
  const last = messages.at(-1);
  return (
    <ScrollView
      testID="thread-scroll"
      contentContainerStyle={[
        styles.content,
        { paddingBottom: (aboveBar ? 0 : insets.bottom) + 24 },
      ]}
    >
      <Text accessibilityRole="header" style={styles.subject}>
        {subjectWithKeyOf(thread)}
      </Text>
      <Text style={styles.meta}>{messageCountLabel(messages.length)}</Text>
      {messages.map((message) =>
        isOpen(message.id) ? (
          <MessageCard
            key={message.id}
            message={message}
            ownEmails={emails}
            now={now}
            onCollapse={
              message === last
                ? undefined
                : () => {
                    toggle(message.id);
                  }
            }
          />
        ) : (
          <CollapsedMessage
            key={message.id}
            message={message}
            ownEmails={emails}
            now={now}
            onExpand={() => {
              toggle(message.id);
            }}
          />
        ),
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { gap: 12, paddingHorizontal: 16, paddingTop: 4 },
  subject: { ...typography.title, fontSize: 24, lineHeight: 30, color: palette.fg },
  meta: { ...typography.caption, color: palette.muted, marginBottom: 4 },
});
