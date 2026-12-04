import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

export type RootStackParamList = {
  Welcome: undefined;
  AddAccount: undefined;
  Inbox: undefined;
};

export type RootRoute = keyof RootStackParamList;

export type RootNavigation = NativeStackNavigationProp<RootStackParamList>;
