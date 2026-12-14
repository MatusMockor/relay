import type { MailClient } from '@relay/client';
import type { DemoState } from '@relay/client/demo';
import type { ThreadId } from '@relay/shared';
import { NavigationContainer } from '@react-navigation/native';
import {
  createNativeStackNavigator,
  type NativeStackScreenProps,
} from '@react-navigation/native-stack';
import { fireEvent, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { ThreadScreen } from '../../src/features/thread/ThreadScreen';
import { rootNavigation } from '../../src/navigation/root-navigation';
import type { RootStackParamList } from '../../src/navigation/routes';
import { navigateInAct } from './composer-driver';
import { findRowFor, LIST_LOAD } from './inbox-driver';
import { renderApp, renderWithClient } from './render-app';

export const BAR_LABELS = [
  'Hotovo',
  'Pripomenúť',
  'Vrátiť do Doručenej pošty',
  'Do koša',
  'Odpovedať',
] as const;

export type BarLabel = (typeof BAR_LABELS)[number];

export const barButton = (label: BarLabel) => screen.queryByRole('button', { name: label });

export const offeredActions = (): readonly BarLabel[] =>
  BAR_LABELS.filter((label) => barButton(label) !== null);

export const openThreadFromList = async (client: MailClient, subject: string): Promise<void> => {
  await renderApp(client);
  await fireEvent.press(await findRowFor(subject, LIST_LOAD));
  await screen.findByRole('header', { name: subject });
};

export const pushThread = async (threadId: ThreadId, subject: string): Promise<void> => {
  await navigateInAct(() => {
    rootNavigation.navigate('Thread', { threadId });
  });
  await screen.findByRole('header', { name: subject });
};

export const makeOwnOnly = (state: DemoState, subject: string): void => {
  const record = [...state.threads.values()].find(({ summary }) => summary.subject === subject);
  const account = state.accounts.find(({ id }) => id === record?.summary.accountId);
  expect(record).toBeDefined();
  expect(account).toBeDefined();
  if (record === undefined || account === undefined) {
    return;
  }
  record.messages = record.messages.map((message) => ({
    ...message,
    from: { name: account.displayName, email: account.email },
  }));
};

export interface CountedClient {
  readonly client: MailClient;
  readonly applied: (type: string) => number;
}

export const countingActions = (client: MailClient): CountedClient => {
  const types: string[] = [];
  return {
    client: {
      ...client,
      applyThreadAction: (threadId, action) => {
        types.push(action.type);
        return client.applyThreadAction(threadId, action);
      },
    },
    applied: (type) => types.filter((applied) => applied === type).length,
  };
};

const Stack = createNativeStackNavigator<RootStackParamList>();

function ReminderProbe({ route }: NativeStackScreenProps<RootStackParamList, 'Reminder'>) {
  return <Text>{`reminder ${route.params.threadId} from ${route.params.from}`}</Text>;
}

export const renderThreadStack = async (client: MailClient, threadId: ThreadId): Promise<void> => {
  await renderWithClient(
    client,
    <NavigationContainer ref={rootNavigation}>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Thread" component={ThreadScreen} initialParams={{ threadId }} />
        <Stack.Screen name="Reminder" component={ReminderProbe} />
      </Stack.Navigator>
    </NavigationContainer>,
  );
};

export interface HeldAccounts {
  readonly client: MailClient;
  readonly release: () => void;
}

export const holdAccounts = (client: MailClient): HeldAccounts => {
  const waiting: (() => void)[] = [];
  let released = false;
  return {
    client: {
      ...client,
      listAccounts: () => {
        if (released) {
          return client.listAccounts();
        }
        return new Promise((resolve) => {
          waiting.push(() => {
            resolve(client.listAccounts());
          });
        });
      },
    },
    release: () => {
      released = true;
      waiting.splice(0).forEach((resume) => {
        resume();
      });
    },
  };
};

export interface HeldMarkRead {
  readonly client: MailClient;
  readonly requested: () => boolean;
  readonly applied: () => readonly string[];
  readonly release: () => void;
}

export const holdMarkRead = (client: MailClient): HeldMarkRead => {
  const types: string[] = [];
  const gate: { open: (() => void) | null; released: boolean } = { open: null, released: false };
  const opened = new Promise<void>((resolve) => {
    gate.open = resolve;
  });
  return {
    client: {
      ...client,
      applyThreadAction: async (threadId, action) => {
        types.push(action.type);
        if (action.type === 'markRead' && !gate.released) {
          await opened;
        }
        return client.applyThreadAction(threadId, action);
      },
    },
    requested: () => types.includes('markRead'),
    applied: () => types,
    release: () => {
      gate.released = true;
      gate.open?.();
    },
  };
};
