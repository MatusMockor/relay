import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { AccountId, ThreadId } from '@relay/shared';

export type RootStackParamList = {
  Welcome: undefined;
  AddAccount: undefined;
  FixPassword: { readonly accountId: AccountId };
  Inbox: undefined;
  Thread: { readonly threadId: ThreadId };
  FolderPicker: undefined;
  AccountPicker: undefined;
};

export type RootRoute = keyof RootStackParamList;

export type RootNavigation = NativeStackNavigationProp<RootStackParamList>;
