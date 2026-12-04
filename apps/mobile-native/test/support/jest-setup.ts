import { resetInboxScope } from '../../src/features/inbox/use-inbox-scope';
import { releaseRenderedApps } from './render-app';

jest.mock(
  'react-native-safe-area-context',
  () =>
    jest.requireActual<{ default: unknown }>('react-native-safe-area-context/jest/mock').default,
);

afterEach(async () => {
  await releaseRenderedApps();
  resetInboxScope();
});
