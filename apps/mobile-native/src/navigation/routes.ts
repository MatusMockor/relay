import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { AccountId } from '@relay/shared';

export type RootStackParamList = {
  Welcome: undefined;
  AddAccount: undefined;
  FixPassword: { readonly accountId: AccountId };
  Inbox: undefined;
  FolderPicker: undefined;
  AccountPicker: undefined;
};

export type RootRoute = keyof RootStackParamList;

export type RootNavigation = NativeStackNavigationProp<RootStackParamList>;
