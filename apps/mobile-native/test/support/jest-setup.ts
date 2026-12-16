import 'react-native-gesture-handler/jestSetup';
import { AppState } from 'react-native';
import { setUpTests } from 'react-native-reanimated';
import { resetInboxScope } from '../../src/features/inbox/use-inbox-scope';
import { appCompletions } from '../../src/features/tasks/completions';
import { appToasts } from '../../src/ui/toasts';
import { authSessionNative, installAuthSessionNative } from './auth-session-native';
import { releaseRenderedApps } from './render-app';
import { nativeLoadDecisions } from './webview-native';

setUpTests();
installAuthSessionNative();

jest.mock('react-native-worklets', () =>
  jest.requireActual<object>('react-native-worklets/src/mock'),
);

jest.mock(
  'react-native-safe-area-context',
  () =>
    jest.requireActual<{ default: unknown }>('react-native-safe-area-context/jest/mock').default,
);

jest.mock('@shopify/flash-list', () => {
  const { FlatList } = jest.requireActual<{ FlatList: unknown }>('react-native');
  return { FlashList: FlatList };
});

jest.mock(
  'react-native-webview/lib/NativeRNCWebViewModule',
  () =>
    jest.requireActual<{ webViewNativeModule: unknown }>('./webview-native').webViewNativeModule,
);

beforeEach(() => {
  Reflect.set(AppState, 'currentState', 'active');
});

afterEach(async () => {
  await releaseRenderedApps();
  appToasts.reset();
  appCompletions.reset();
  resetInboxScope();
  nativeLoadDecisions.splice(0);
  authSessionNative.reset();
});
