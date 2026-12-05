import { installMailDom } from '@relay/client/mail-dom';
import { routeNodeSocketsToShims } from '@relay/react-native-node/testing';
import { afterAll, afterEach, beforeAll, expect, vi } from 'vitest';
import { type MailPageFixture, startMailPageFixture } from './mail-page-fixture';

export interface MailPageSuite {
  start(): Promise<MailPageFixture>;
  track(cleanup: () => Promise<void> | void): void;
}

export const mailPageSuite = (): MailPageSuite => {
  const cleanups: (() => Promise<void> | void)[] = [];
  let restoreSockets: () => void = () => undefined;

  beforeAll(() => {
    vi.stubGlobal('DOMParser', undefined);
    installMailDom(globalThis);
    restoreSockets = routeNodeSocketsToShims();
  });

  afterAll(() => {
    restoreSockets();
    vi.unstubAllGlobals();
  });

  afterEach(async () => {
    const failures: unknown[] = [];
    for (const cleanup of cleanups.splice(0).reverse()) {
      await Promise.resolve()
        .then(cleanup)
        .catch((failure: unknown) => {
          failures.push(failure);
        });
    }
    expect(failures).toEqual([]);
  });

  return {
    start: async () => {
      const fixture = await startMailPageFixture();
      cleanups.push(() => fixture.close());
      return fixture;
    },
    track: (cleanup) => {
      cleanups.push(cleanup);
    },
  };
};
