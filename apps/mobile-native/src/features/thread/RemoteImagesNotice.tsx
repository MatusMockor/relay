import { Pressable, StyleSheet, Text, View } from 'react-native';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';

export interface RemoteImagesNoticeProps {
  readonly onShow: () => void;
}

export function RemoteImagesNotice({ onShow }: RemoteImagesNoticeProps) {
  return (
    <View style={styles.notice}>
      <Text style={styles.text}>Obrázky z internetu sú skryté.</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Zobraziť obrázky"
        onPress={onShow}
        hitSlop={4}
        style={({ pressed }) => [styles.button, pressed ? styles.pressed : null]}
      >
        <Text style={styles.label}>Zobraziť obrázky</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
    paddingLeft: 12,
    borderRadius: 12,
    backgroundColor: palette.raised,
  },
  text: { ...typography.caption, flex: 1, color: palette.fg2 },
  button: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  pressed: { opacity: 0.7 },
  label: { ...typography.label, color: palette.accent },
});
