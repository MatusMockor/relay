import { resetInboxScope } from '../../src/features/inbox/use-inbox-scope';
import { releaseRenderedApps } from './render-app';
import { nativeLoadDecisions } from './webview-native';

jest.mock(
  'react-native-safe-area-context',
  () =>
    jest.requireActual<{ default: unknown }>('react-native-safe-area-context/jest/mock').default,
);

jest.mock(
  'react-native-webview/lib/NativeRNCWebViewModule',
  () =>
    jest.requireActual<{ webViewNativeModule: unknown }>('./webview-native').webViewNativeModule,
);

afterEach(async () => {
  await releaseRenderedApps();
  resetInboxScope();
  nativeLoadDecisions.splice(0);
});
