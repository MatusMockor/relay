import type { ListPaging } from '@relay/client/react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { Button } from '../../ui/Button';

const LOADING_MORE = 'Načítavam ďalšie správy...';
const MORE_FAILED = 'Ďalšie správy sa nepodarilo načítať';

export function ListFooter({ paging }: { readonly paging: ListPaging }) {
  if (paging.failed) {
    return (
      <View style={styles.footer} accessibilityLiveRegion="polite">
        <Text style={styles.message}>{MORE_FAILED}</Text>
        <Button label="Skúsiť znova" variant="quiet" onPress={paging.retry} />
      </View>
    );
  }
  if (!paging.loadingMore) {
    return null;
  }
  return (
    <View
      style={styles.footer}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={LOADING_MORE}
    >
      <ActivityIndicator color={palette.fg2} />
    </View>
  );
}

const styles = StyleSheet.create({
  footer: { alignItems: 'center', gap: 12, paddingVertical: 20 },
  message: { ...typography.body, color: palette.fg2, textAlign: 'center' },
});
