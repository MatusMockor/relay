import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps, NavigatorScreenParams } from '@react-navigation/native';
import type {
  NativeStackNavigationProp,
  NativeStackScreenProps,
} from '@react-navigation/native-stack';
import type { AccountId, ThreadId } from '@relay/shared';

export type ThreadOrigin = 'mail' | 'tasks' | 'search';

export const DEFAULT_THREAD_ORIGIN: ThreadOrigin = 'mail';

export type AddAccountOrigin = 'welcome' | 'accounts' | 'inbox';

export type MainTabParamList = {
  Mail: undefined;
  Tasks: undefined;
  Search: undefined;
};

export type RootStackParamList = {
  Welcome: undefined;
  AddAccount: { readonly origin: AddAccountOrigin } | undefined;
  Accounts: undefined;
  FixPassword: { readonly accountId: AccountId };
  Main: NavigatorScreenParams<MainTabParamList>;
  Thread: { readonly threadId: ThreadId; readonly origin?: ThreadOrigin };
  FolderPicker: undefined;
  AccountPicker: undefined;
  AddAccountSheet: undefined;
  Compose: { readonly sessionId: string };
  SenderPicker: { readonly sessionId: string };
  Reminder: { readonly threadId: ThreadId; readonly from: 'list' | 'thread' };
  AddTask: { readonly threadId: ThreadId };
};

export type RootRoute = keyof RootStackParamList;

export type MainTab = keyof MainTabParamList;

export type RootNavigation = NativeStackNavigationProp<RootStackParamList>;

export type MainTabScreenProps<Tab extends MainTab> = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, Tab>,
  NativeStackScreenProps<RootStackParamList>
>;

export type MainTabNavigation = MainTabScreenProps<MainTab>['navigation'];
