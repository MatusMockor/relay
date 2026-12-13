import { Pressable, StyleSheet, Text, View } from 'react-native';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { SfSymbol } from '../../ui/SfSymbol';

export interface RemoteImagesNoticeProps {
  readonly onShow: () => void;
}

export function RemoteImagesNotice({ onShow }: RemoteImagesNoticeProps) {
  return (
    <View style={styles.notice}>
      <SfSymbol name="photo" color={palette.muted} size={15} />
      <Text numberOfLines={1} style={styles.text}>
        Obrázky sú skryté
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Zobraziť obrázky"
        onPress={onShow}
        style={({ pressed }) => [styles.button, pressed ? styles.pressed : null]}
      >
        <Text style={styles.label}>Zobraziť</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: -8,
    marginBottom: 4,
  },
  text: { ...typography.caption, flex: 1, color: palette.muted },
  button: { minHeight: 44, minWidth: 44, justifyContent: 'center', paddingLeft: 12 },
  pressed: { opacity: 0.5 },
  label: { ...typography.caption, fontFamily: typography.label.fontFamily, color: palette.accent },
});
