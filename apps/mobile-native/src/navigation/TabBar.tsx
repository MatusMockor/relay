import { BottomTabBar, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { View } from 'react-native';

export function TabBar(props: BottomTabBarProps) {
  return (
    <View accessibilityRole="tabbar" collapsable={false}>
      <BottomTabBar {...props} />
    </View>
  );
}
