import { Pressable, StyleSheet, Text } from 'react-native';
import { useAppServices } from '../../app/app-services';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';

export const PRIVACY_POLICY_URL = 'https://relay.codevo.app/privacy';
const PRIVACY_POLICY_LABEL = 'Zásady ochrany súkromia';

export function PrivacyPolicyLink() {
  const { urls } = useAppServices();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={PRIVACY_POLICY_LABEL}
      onPress={() => {
        urls.open(PRIVACY_POLICY_URL).catch(() => undefined);
      }}
      style={({ pressed }) => [styles.link, pressed && styles.pressed]}
    >
      <Text style={styles.label}>{PRIVACY_POLICY_LABEL}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  link: { minHeight: 44, justifyContent: 'center', alignSelf: 'center', paddingHorizontal: 12 },
  pressed: { opacity: 0.7 },
  label: { ...typography.caption, color: palette.muted, textDecorationLine: 'underline' },
});
