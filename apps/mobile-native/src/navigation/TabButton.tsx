import type { BottomTabBarButtonProps } from '@react-navigation/bottom-tabs';
import { Pressable } from 'react-native';

export function TabButton({
  children,
  style,
  onPress,
  onLongPress,
  testID,
  'aria-label': label,
  'aria-selected': selected,
  accessibilityLargeContentTitle,
}: BottomTabBarButtonProps) {
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: selected === true }}
      accessibilityLargeContentTitle={accessibilityLargeContentTitle}
      accessibilityShowsLargeContentViewer
      onPress={onPress}
      onLongPress={onLongPress}
      testID={testID}
      style={style}
    >
      {children}
    </Pressable>
  );
}
