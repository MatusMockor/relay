import { useAccounts } from '@relay/client/react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { AccountsScreen } from '../features/accounts/AccountsScreen';
import { AddAccountScreen } from '../features/accounts/AddAccountScreen';
import { FixPasswordScreen } from '../features/accounts/FixPasswordScreen';
import { ReminderSheetScreen } from '../features/actions/ReminderSheetScreen';
import { ComposerScreen } from '../features/compose/ComposerScreen';
import { SenderPickerScreen } from '../features/compose/SenderPickerScreen';
import { AccountPickerScreen } from '../features/inbox/AccountPickerScreen';
import { AddAccountSheetScreen } from '../features/inbox/AddAccountSheetScreen';
import { FolderPickerScreen } from '../features/inbox/FolderPickerScreen';
import { ThreadScreen } from '../features/thread/ThreadScreen';
import { AddTaskScreen } from '../features/tasks/AddTaskScreen';
import { WelcomeScreen } from '../features/welcome/WelcomeScreen';
import { palette } from '../theme/palette';
import { typography } from '../theme/typography';
import { Button } from '../ui/Button';
import { MainTabs } from './MainTabs';
import { navigationTheme } from './navigation-theme';
import { rootNavigation } from './root-navigation';
import type { RootStackParamList } from './routes';

const Stack = createNativeStackNavigator<RootStackParamList>();

const FORM_OPTIONS = {
  headerShown: true,
  title: '',
  headerShadowVisible: false,
  headerBackButtonDisplayMode: 'minimal',
  headerTintColor: palette.fg,
  headerStyle: { backgroundColor: palette.bg },
} as const;

const PICKER_OPTIONS = {
  presentation: 'formSheet',
  sheetAllowedDetents: 'fitToContents',
  sheetGrabberVisible: true,
  sheetCornerRadius: 20,
  contentStyle: { backgroundColor: palette.panel },
} as const;

function AccountsFailed({ onRetry }: { readonly onRetry: () => void }) {
  return (
    <View style={styles.center}>
      <Text style={styles.message}>Účty sa nepodarilo načítať</Text>
      <Button label="Skúsiť znova" variant="quiet" onPress={onRetry} />
    </View>
  );
}

export function RootNavigator() {
  const accounts = useAccounts();
  const loaded = accounts.data;
  if (loaded === undefined && accounts.isError) {
    return <AccountsFailed onRetry={() => void accounts.refetch()} />;
  }
  if (loaded === undefined) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={palette.fg} />
      </View>
    );
  }
  return (
    <NavigationContainer ref={rootNavigation} theme={navigationTheme}>
      <Stack.Navigator
        initialRouteName={loaded.length === 0 ? 'Welcome' : 'Main'}
        screenOptions={{ headerShown: false, contentStyle: styles.content }}
      >
        <Stack.Screen name="Welcome" component={WelcomeScreen} />
        <Stack.Screen name="AddAccount" component={AddAccountScreen} options={FORM_OPTIONS} />
        <Stack.Screen name="FixPassword" component={FixPasswordScreen} options={FORM_OPTIONS} />
        <Stack.Screen name="Accounts" component={AccountsScreen} options={FORM_OPTIONS} />
        <Stack.Screen name="Main" component={MainTabs} />
        <Stack.Screen name="Thread" component={ThreadScreen} />
        <Stack.Screen
          name="Compose"
          component={ComposerScreen}
          options={{ presentation: 'modal' }}
        />
        <Stack.Group screenOptions={PICKER_OPTIONS}>
          <Stack.Screen name="FolderPicker" component={FolderPickerScreen} />
          <Stack.Screen name="AccountPicker" component={AccountPickerScreen} />
          <Stack.Screen name="AddAccountSheet" component={AddAccountSheetScreen} />
          <Stack.Screen name="SenderPicker" component={SenderPickerScreen} />
          <Stack.Screen name="Reminder" component={ReminderSheetScreen} />
          <Stack.Screen name="AddTask" component={AddTaskScreen} />
        </Stack.Group>
      </Stack.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    padding: 24,
    backgroundColor: palette.bg,
  },
  message: { ...typography.body, color: palette.fg, textAlign: 'center' },
  content: { backgroundColor: palette.bg },
});
