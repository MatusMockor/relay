import type { AttachmentMeta } from '@relay/shared';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { displayFilename } from '../../platform/safe-filename';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { Button } from '../../ui/Button';
import { formatByteSize } from './byte-size';
import { useOpenAttachment } from './use-open-attachment';

export function AttachmentItem({ attachment }: { readonly attachment: AttachmentMeta }) {
  const { pending, error, open } = useOpenAttachment(attachment);
  const name = displayFilename(attachment.filename);
  return (
    <View style={styles.item}>
      <View style={styles.row}>
        <View style={styles.details}>
          <Text style={styles.name} numberOfLines={2}>
            {name}
          </Text>
          <Text style={styles.size}>{formatByteSize(attachment.size)}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Otvoriť ${name}`}
          accessibilityState={{ disabled: pending, busy: pending }}
          disabled={pending}
          onPress={open}
          style={({ pressed }) => [styles.open, pressed && styles.pressed]}
        >
          {pending ? (
            <ActivityIndicator color={palette.fg} />
          ) : (
            <Text style={styles.openLabel}>Otvoriť</Text>
          )}
        </Pressable>
      </View>
      {error === null || pending ? null : (
        <View style={styles.error} accessibilityLiveRegion="polite">
          <Text accessibilityRole="alert" style={styles.errorText}>
            {error}
          </Text>
          <Button label="Skúsiť znova" variant="quiet" onPress={open} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  item: {
    gap: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: palette.raised,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.line,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  details: { flex: 1, gap: 2 },
  name: { ...typography.label, color: palette.fg },
  size: { ...typography.caption, color: palette.muted },
  open: {
    minHeight: 44,
    minWidth: 88,
    paddingHorizontal: 14,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.panel,
    borderWidth: 1,
    borderColor: palette.line,
  },
  pressed: { opacity: 0.85 },
  openLabel: { ...typography.label, color: palette.accent },
  error: { gap: 10 },
  errorText: { ...typography.caption, color: palette.bad },
});
