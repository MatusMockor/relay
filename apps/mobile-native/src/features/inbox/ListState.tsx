import { useEffect } from 'react';
import { AccessibilityInfo, ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { Button } from '../../ui/Button';

export type ListStateProps = (
  | { readonly kind: 'loading' }
  | { readonly kind: 'empty' }
  | { readonly kind: 'error'; readonly onRetry: () => void }
) & { readonly message?: string };

export const LIST_MESSAGES = {
  loading: 'Načítavam poštu...',
  empty: 'Žiadne správy',
  error: 'Poštu sa nepodarilo načítať',
} as const;

export function ListState(props: ListStateProps) {
  const { kind } = props;
  const message = props.message ?? LIST_MESSAGES[kind];
  useEffect(() => {
    if (kind === 'loading') {
      return;
    }
    AccessibilityInfo.announceForAccessibility(message);
  }, [kind, message]);
  return (
    <View style={styles.center} accessibilityLiveRegion="polite">
      {props.kind === 'loading' ? <ActivityIndicator color={palette.fg2} /> : null}
      <Text style={styles.message}>{message}</Text>
      {props.kind === 'error' ? (
        <Button label="Skúsiť znova" variant="quiet" onPress={props.onRetry} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  message: { ...typography.body, color: palette.fg2, textAlign: 'center' },
});
