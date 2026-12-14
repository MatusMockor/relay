import { DELETE_FOREVER_HINT, type ThreadActionId } from '@relay/client/mobile';
import { Pressable, StyleSheet, Text } from 'react-native';
import { palette } from '../../theme/palette';
import { fontFamily } from '../../theme/typography';
import { SfSymbol } from '../../ui/SfSymbol';
import { THREAD_BAR_ITEMS } from './thread-bar-items';

export interface ThreadBarToolProps {
  readonly action: ThreadActionId;
  readonly busy: boolean;
  readonly onPress: () => void;
}

export function ThreadBarTool({ action, busy, onPress }: ThreadBarToolProps) {
  const item = THREAD_BAR_ITEMS[action];
  const destructive = item.destructive === true;
  const color = destructive ? palette.bad : palette.fg2;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={item.label}
      accessibilityHint={action === 'deleteForever' ? DELETE_FOREVER_HINT : undefined}
      accessibilityState={{ disabled: busy }}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.tool,
        pressed ? styles.pressed : null,
        busy ? styles.busy : null,
      ]}
    >
      <SfSymbol name={item.symbol} color={color} size={22} />
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.85}
        maxFontSizeMultiplier={1.3}
        style={[styles.title, destructive ? styles.destructive : null]}
      >
        {item.title}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tool: {
    flexGrow: 1,
    flexBasis: 0,
    minWidth: 44,
    minHeight: 48,
    paddingHorizontal: 2,
    gap: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.5 },
  busy: { opacity: 0.4 },
  title: {
    fontFamily: fontFamily.medium,
    fontSize: 11,
    lineHeight: 14,
    color: palette.fg3,
    textAlign: 'center',
  },
  destructive: { color: palette.bad },
});
