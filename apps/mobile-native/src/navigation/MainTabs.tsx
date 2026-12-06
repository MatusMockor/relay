import {
  type BottomTabNavigationOptions,
  createBottomTabNavigator,
} from '@react-navigation/bottom-tabs';
import type { ComponentType } from 'react';
import { InboxScreen } from '../features/inbox/InboxScreen';
import { SearchScreen } from '../features/search/SearchScreen';
import { TasksScreen } from '../features/tasks/TasksScreen';
import { palette } from '../theme/palette';
import { fontFamily } from '../theme/typography';
import type { MainTabParamList } from './routes';
import { TabBar } from './TabBar';
import { TabButton } from './TabButton';
import { MailTabIcon, SearchTabIcon, type TabIconProps, TasksTabIcon } from '../ui/tab-icons';

const Tab = createBottomTabNavigator<MainTabParamList>();

const SCREEN_OPTIONS: BottomTabNavigationOptions = {
  headerShown: false,
  tabBarActiveTintColor: palette.accent,
  tabBarInactiveTintColor: palette.muted,
  tabBarStyle: { backgroundColor: palette.bg, borderTopColor: palette.line },
  tabBarLabelStyle: { fontFamily: fontFamily.medium, fontSize: 11 },
  sceneStyle: { backgroundColor: palette.bg },
};

const tab = (title: string, Icon: ComponentType<TabIconProps>): BottomTabNavigationOptions => ({
  title,
  tabBarAccessibilityLabel: title,
  tabBarButton: (props) => <TabButton {...props} />,
  tabBarIcon: ({ color }) => <Icon color={color} />,
});

export function MainTabs() {
  return (
    <Tab.Navigator screenOptions={SCREEN_OPTIONS} tabBar={(props) => <TabBar {...props} />}>
      <Tab.Screen name="Mail" component={InboxScreen} options={tab('Pošta', MailTabIcon)} />
      <Tab.Screen name="Tasks" component={TasksScreen} options={tab('Úlohy', TasksTabIcon)} />
      <Tab.Screen name="Search" component={SearchScreen} options={tab('Hľadať', SearchTabIcon)} />
    </Tab.Navigator>
  );
}
