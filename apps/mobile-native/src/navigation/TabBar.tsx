import { BottomTabBar, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useIsFocused } from '@react-navigation/native';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useToastInset } from '../ui/toast-inset';

export function TabBar(props: BottomTabBarProps) {
  const focused = useIsFocused();
  const [height, setHeight] = useState(0);
  const setTabBar = useToastInset((state) => state.setTabBar);
  useEffect(() => {
    setTabBar(focused ? height : 0);
    return () => {
      setTabBar(0);
    };
  }, [focused, height, setTabBar]);
  return (
    <View
      accessibilityRole="tabbar"
      collapsable={false}
      onLayout={({ nativeEvent }) => {
        setHeight(nativeEvent.layout.height);
      }}
    >
      <BottomTabBar {...props} />
    </View>
  );
}
