import { NativeModules } from 'react-native';
import * as worklets from 'react-native-worklets';
import { waitFor } from '@testing-library/react-native';
import { MemorySecretStore } from '@relay/local-runtime/testing';
import type { CoreHostInput } from '@relay/mobile-core';
import { NO_DEV_TRUST } from '@relay/react-native-node/sockets';
import { GOOGLE_SIGN_IN_CANCELLED } from '@relay/shared/domain';
import { openDatabase } from '@relay/store-sqlite';
import { E2E_BUNDLE_IDENTIFIER } from '../../../app-variant';
import { authSessionNative } from '../../../test/support/auth-session-native';
import { memoryPlatform } from '../../../test/support/memory-platform';
import { googlePlatformServices } from '../../platform/google-platform-services';
import { CORE_TRANSPORTS } from '../../session/core-transports';
import { mobileCoreOptions } from '../core-options';
import { runInProcessCore } from '../run-in-process-core';
import { workerMain } from '../worker-entry';

const E2E_CLIENT_ID = '000000000000-relaye2e.apps.googleusercontent.com';
const REDIRECT = 'com.googleusercontent.apps.000000000000-relaye2e:/oauth2redirect';

const E2E_EXTRA = {
  e2eHoldHistory: true,
  googleOAuth: { iosClientId: E2E_CLIENT_ID },
  e2eGoogle: {
    authEndpoint: 'http://127.0.0.1:8096/auth',
    tokenEndpoint: 'http://127.0.0.1:8096/token',
  },
  e2eRoutes: [
    { from: { host: 'imap.gmail.com', port: 993 }, to: { host: '127.0.0.1', port: 3993 } },
    { from: { host: 'smtp.gmail.com', port: 465 }, to: { host: '127.0.0.1', port: 3465 } },
  ],
};

const memoryDatabase: CoreHostInput['openDatabase'] = () =>
  openDatabase(':memory:', { transactionScope: 'explicit' });

describe('mobileCoreOptions', () => {
  const scheduleOnRuntime = jest.spyOn(worklets, 'scheduleOnRuntime');

  beforeEach(() => {
    scheduleOnRuntime.mockImplementation(() => undefined);
    Reflect.set(NativeModules, 'RelayWorkerGlue', { install: () => true });
    Reflect.set(globalThis, '__relayInstallOnWorker', jest.fn());
  });

  afterEach(() => {
    Reflect.deleteProperty(NativeModules, 'RelayWorkerGlue');
    Reflect.deleteProperty(globalThis, '__relayInstallOnWorker');
  });

  it('passes the Google config and the history hold to both transports', async () => {
    const options = mobileCoreOptions(E2E_EXTRA, E2E_BUNDLE_IDENTIFIER);
    expect(options).toEqual({
      historyCadence: { startDelayMs: 3_600_000 },
      google: {
        clientId: E2E_CLIENT_ID,
        redirectUri: REDIRECT,
        authEndpoint: 'http://127.0.0.1:8096/auth',
        tokenEndpoint: 'http://127.0.0.1:8096/token',
        ephemeralSession: true,
      },
    });

    CORE_TRANSPORTS.worker(memoryPlatform(NO_DEV_TRUST), options);
    const boot = scheduleOnRuntime.mock.calls.findLast((call) => call[1] === workerMain);
    expect(boot?.slice(3)).toEqual([options]);

    const platform = memoryPlatform(
      NO_DEV_TRUST,
      [],
      new MemorySecretStore(),
      googlePlatformServices(options.google),
    );
    const connection = runInProcessCore(platform, memoryDatabase, null, options);
    const signIn = connection.bridge.invoke('oauth.google.authorize', { mode: 'local' });
    await waitFor(() => {
      expect(authSessionNative.openings).toHaveLength(1);
    });
    const [opening] = authSessionNative.openings;
    expect(opening?.url.startsWith('http://127.0.0.1:8096/auth?')).toBe(true);
    expect(opening?.redirectUrl).toBe(REDIRECT);
    expect(opening?.options).toMatchObject({ preferEphemeralSession: true });

    await connection.bridge.invoke('oauth.google.cancel');
    expect(await signIn).toEqual({
      ok: false,
      error: { code: 'provider_error', message: GOOGLE_SIGN_IN_CANCELLED },
    });
    expect(authSessionNative.dismissals).toBe(1);
    await connection.shutdown();
  });

  it('has neither without the e2e configuration', () => {
    expect(mobileCoreOptions({ coreRuntime: 'worker' }, E2E_BUNDLE_IDENTIFIER)).toEqual({});
  });
});
