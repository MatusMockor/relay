import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { Button } from '../../ui/Button';

export interface BodyNoticeProps {
  readonly text: string;
  readonly busy?: boolean;
  readonly onRetry?: () => void;
}

export function BodyNotice({ text, busy = false, onRetry }: BodyNoticeProps) {
  return (
    <View style={styles.notice} accessibilityLiveRegion="polite">
      {busy ? <ActivityIndicator color={palette.fg2} /> : null}
      <Text style={styles.text}>{text}</Text>
      {onRetry === undefined ? null : (
        <Button label="Skúsiť znova" variant="quiet" onPress={onRetry} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  notice: { gap: 12, paddingVertical: 8 },
  text: { ...typography.caption, color: palette.muted },
});
