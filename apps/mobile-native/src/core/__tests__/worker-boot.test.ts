import { createInProcessChannelPair, type FromCore, type ToCore } from '@relay/mobile-core';
import { NO_DEV_TRUST } from '@relay/react-native-node/sockets';
import { memoryPlatform } from '../../../test/support/memory-platform';
import { connectAppSide } from '../connect-app-side';
import { openWorkerDatabase } from '../open-worker-database';
import { bootWorkerCore, prepareWorkerGlobals } from '../worker-boot';

const SETUP_FAILURE = '__relayWorkerSetupFailure';

const withNativeRandom = (): object => ({
  __relayGetRandomValues: (buffer: ArrayBuffer, offset: number, length: number) => {
    new Uint8Array(buffer, offset, length).fill(7);
  },
});

const revokedTarget = (): object => {
  const { proxy, revoke } = Proxy.revocable({}, {});
  revoke();
  return proxy;
};

describe('worker boot', () => {
  afterEach(() => {
    Reflect.deleteProperty(globalThis, SETUP_FAILURE);
  });

  it('boots the core once the worker globals are installed', () => {
    const posted: FromCore[] = [];
    const boot = jest.fn();

    prepareWorkerGlobals(withNativeRandom());
    bootWorkerCore((message) => posted.push(message), boot);

    expect(boot).toHaveBeenCalledTimes(1);
    expect(posted).toEqual([]);
  });

  it('reports boot.failed instead of booting when the worker globals failed', () => {
    const posted: FromCore[] = [];
    const boot = jest.fn();

    prepareWorkerGlobals(revokedTarget());
    bootWorkerCore((message) => posted.push(message), boot);

    expect(boot).not.toHaveBeenCalled();
    expect(posted).toEqual([
      {
        type: 'boot.failed',
        error: {
          code: 'internal',
          message: expect.stringContaining('The worker globals failed to install') as unknown,
        },
      },
    ]);
  });

  it('forgets an earlier setup failure once the globals install again', () => {
    const boot = jest.fn();

    prepareWorkerGlobals(revokedTarget());
    prepareWorkerGlobals(withNativeRandom());
    bootWorkerCore(() => undefined, boot);

    expect(boot).toHaveBeenCalledTimes(1);
  });

  it('reports boot.failed when the core cannot start', () => {
    const posted: FromCore[] = [];

    prepareWorkerGlobals(withNativeRandom());
    bootWorkerCore(
      (message) => posted.push(message),
      () => {
        openWorkerDatabase(() => undefined);
      },
    );

    expect(posted).toEqual([
      {
        type: 'boot.failed',
        error: { code: 'internal', message: expect.stringContaining('op-sqlite') as unknown },
      },
    ]);
  });

  it('rejects the app-side boot with the setup failure', async () => {
    const pair = createInProcessChannelPair<FromCore, ToCore>();
    const connection = connectAppSide(pair.app, memoryPlatform(NO_DEV_TRUST));

    prepareWorkerGlobals(revokedTarget());
    bootWorkerCore(
      (message) => {
        pair.core.post(message);
      },
      () => undefined,
    );

    await expect(connection.ready).rejects.toThrow(/The worker globals failed to install/);
    await connection.shutdown();
  });

  it('reports boot.failed when the native random source is missing', () => {
    const posted: FromCore[] = [];
    const boot = jest.fn();

    prepareWorkerGlobals({});
    bootWorkerCore((message) => posted.push(message), boot);

    expect(boot).not.toHaveBeenCalled();
    expect(posted).toEqual([
      {
        type: 'boot.failed',
        error: {
          code: 'internal',
          message: expect.stringContaining('native random source') as unknown,
        },
      },
    ]);
  });
});
