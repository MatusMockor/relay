import type { MailClient } from '@relay/client';
import { buildDemoState, createDemoMailClient } from '@relay/client/demo';
import { createNavigationContainerRef, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { act, screen } from '@testing-library/react-native';
import { fillAccount, submitAccount } from '../../../../test/support/account-form-driver';
import { renderWithClient } from '../../../../test/support/render-app';
import type { RootStackParamList } from '../../../navigation/routes';
import { InboxScreen } from '../../inbox/InboxScreen';
import { WelcomeScreen } from '../../welcome/WelcomeScreen';
import { AddAccountScreen } from '../AddAccountScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();

const slowAccountClient = () => {
  const demo = createDemoMailClient({
    state: { ...buildDemoState(new Date()), accounts: [] },
  });
  const pending = { finish: (): void => undefined };
  const client: MailClient = {
    ...demo,
    createAccount: async (input) => {
      await new Promise<void>((resolve) => {
        pending.finish = resolve;
      });
      return demo.createAccount(input);
    },
  };
  return { client, pending };
};

describe('add account after the user left', () => {
  it('does not reset the navigation when the account is created later', async () => {
    const { client, pending } = slowAccountClient();
    const navigation = createNavigationContainerRef<RootStackParamList>();
    await renderWithClient(
      client,
      <NavigationContainer ref={navigation}>
        <Stack.Navigator initialRouteName="Welcome" screenOptions={{ headerShown: false }}>
          <Stack.Screen name="Welcome" component={WelcomeScreen} />
          <Stack.Screen name="AddAccount" component={AddAccountScreen} />
          <Stack.Screen name="Inbox" component={InboxScreen} />
        </Stack.Navigator>
      </NavigationContainer>,
    );
    await act(() => {
      navigation.navigate('AddAccount');
    });
    await fillAccount('jana@firma.sk', 'tajne-heslo');
    await submitAccount();

    await act(() => {
      navigation.goBack();
    });
    await act(async () => {
      pending.finish();
      await new Promise((resolve) => setTimeout(resolve, 20));
    });

    expect(navigation.getCurrentRoute()?.name).toBe('Welcome');
    expect(screen.queryByText('Doručená pošta')).toBeNull();
  });
});
