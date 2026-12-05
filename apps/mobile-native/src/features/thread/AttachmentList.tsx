import type { AttachmentMeta } from '@relay/shared';
import { StyleSheet, View } from 'react-native';
import { AttachmentItem } from './AttachmentItem';

export interface AttachmentListProps {
  readonly attachments: readonly AttachmentMeta[];
}

export function AttachmentList({ attachments }: AttachmentListProps) {
  const listed = attachments.filter((attachment) => !attachment.inline);
  if (listed.length === 0) {
    return null;
  }
  return (
    <View style={styles.list} testID="attachment-list">
      {listed.map((attachment) => (
        <AttachmentItem key={attachment.id} attachment={attachment} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 10 },
});
