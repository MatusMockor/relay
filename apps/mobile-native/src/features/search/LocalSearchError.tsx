import { StyleSheet, Text, View } from 'react-native';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { Button } from '../../ui/Button';
import { useAnnouncement } from '../../ui/use-announcement';

const LOCAL_FAILED = 'Hľadanie zlyhalo';

export function LocalSearchError({ onRetry }: { readonly onRetry: () => void }) {
  useAnnouncement(LOCAL_FAILED);
  return (
    <View style={styles.box}>
      <Text accessibilityLiveRegion="polite" style={styles.message}>
        {LOCAL_FAILED}
      </Text>
      <Button
        label="Skúsiť znova"
        accessibilityLabel="Skúsiť znova hľadať v telefóne"
        variant="quiet"
        onPress={onRetry}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'flex-start', gap: 8, paddingHorizontal: 20, paddingTop: 16 },
  message: { ...typography.body, color: palette.fg2 },
});
