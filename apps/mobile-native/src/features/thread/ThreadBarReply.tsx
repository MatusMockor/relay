import { Pressable, StyleSheet, Text } from 'react-native';
import { palette } from '../../theme/palette';
import { fontFamily } from '../../theme/typography';
import { SfSymbol } from '../../ui/SfSymbol';
import { THREAD_BAR_ITEMS } from './thread-bar-items';

const ACCENT_TINT = `${palette.accent}2e`;

export interface ThreadBarReplyProps {
  readonly busy: boolean;
  readonly onPress: () => void;
}

export function ThreadBarReply({ busy, onPress }: ThreadBarReplyProps) {
  const item = THREAD_BAR_ITEMS.reply;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={item.label}
      accessibilityState={{ disabled: busy }}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.reply,
        pressed ? styles.pressed : null,
        busy ? styles.busy : null,
      ]}
    >
      <SfSymbol name={item.symbol} color={palette.accent} size={17} weight="medium" />
      <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={styles.title}>
        {item.title}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  reply: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: 8,
    minHeight: 44,
    marginLeft: 8,
    paddingLeft: 16,
    paddingRight: 18,
    borderRadius: 22,
    backgroundColor: ACCENT_TINT,
  },
  pressed: { opacity: 0.6 },
  busy: { opacity: 0.4 },
  title: { fontFamily: fontFamily.semiBold, fontSize: 15, lineHeight: 20, color: palette.accent },
});
