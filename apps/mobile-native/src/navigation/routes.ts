import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { AccountId, ThreadId } from '@relay/shared';

export type ThreadOrigin = 'mail' | 'tasks' | 'search';

export const DEFAULT_THREAD_ORIGIN: ThreadOrigin = 'mail';

export type RootStackParamList = {
  Welcome: undefined;
  AddAccount: undefined;
  FixPassword: { readonly accountId: AccountId };
  Inbox: undefined;
  Thread: { readonly threadId: ThreadId; readonly origin?: ThreadOrigin };
  FolderPicker: undefined;
  AccountPicker: undefined;
  Compose: { readonly sessionId: string };
  SenderPicker: { readonly sessionId: string };
  Reminder: { readonly threadId: ThreadId; readonly from: 'list' | 'thread' };
  AddTask: { readonly threadId: ThreadId };
};

export type RootRoute = keyof RootStackParamList;

export type RootNavigation = NativeStackNavigationProp<RootStackParamList>;
