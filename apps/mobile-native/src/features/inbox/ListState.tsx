import { useEffect } from 'react';
import { AccessibilityInfo, ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { Button } from '../../ui/Button';

export type ListStateProps =
  | { readonly kind: 'loading' }
  | { readonly kind: 'empty' }
  | { readonly kind: 'error'; readonly onRetry: () => void };

const MESSAGES = {
  loading: 'Načítavam poštu...',
  empty: 'Žiadne správy',
  error: 'Poštu sa nepodarilo načítať',
} as const;

export function ListState(props: ListStateProps) {
  const { kind } = props;
  useEffect(() => {
    if (kind === 'loading') {
      return;
    }
    AccessibilityInfo.announceForAccessibility(MESSAGES[kind]);
  }, [kind]);
  return (
    <View style={styles.center} accessibilityLiveRegion="polite">
      {props.kind === 'loading' ? <ActivityIndicator color={palette.fg2} /> : null}
      <Text style={styles.message}>{MESSAGES[props.kind]}</Text>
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
