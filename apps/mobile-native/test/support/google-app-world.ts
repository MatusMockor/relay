import { existsSync, readFileSync } from 'node:fs';
import type { MailClient } from '@relay/client';
import { createLocalMailClient } from '@relay/client/local';
import {
  createGoogleMailbox,
  GOOGLE_TEST_CLIENT_ID,
  type GoogleMailbox,
  type GoogleSignInStub,
  googleTestConfig,
  startGoogleSignInStub,
  testInfra,
} from '@relay/config/test-infra';
import { ManualTime, MemorySecretStore } from '@relay/local-runtime/testing';
import { routeCommonJsSocketsToShims } from '@relay/react-native-node/testing';
import type { MobileGoogleConfig } from '@relay/shared/domain';
import type { QueryClient } from '@tanstack/react-query';
import { coreGoogleSignIn } from '../../src/session/core-google-sign-in';
import { type Cleanups, tempDatabaseFile } from './accounts-world';
import { FollowingAuthSheet, startGoogleCore } from './google-sign-in-world';
import { releaseRenderedApps, renderApp, testServices } from './render-app';

export interface GoogleApp {
  readonly client: MailClient;
  readonly queryClient: QueryClient;
  stop(): Promise<void>;
}

export interface GoogleAppOptions {
  readonly configured?: boolean;
  readonly before?: (client: MailClient) => Promise<void>;
}

export interface GoogleAppWorld {
  readonly mailbox: GoogleMailbox;
  readonly stub: GoogleSignInStub;
  readonly sheet: FollowingAuthSheet;
  readonly secrets: MemorySecretStore;
  readonly time: ManualTime;
  readonly logs: readonly string[];
  readonly cleanups: Cleanups;
  start(options?: GoogleAppOptions): Promise<GoogleApp>;
  storedTexts(): string[];
  keepAccessToken(): void;
}

interface WorldState {
  mailbox: GoogleMailbox;
  stub: GoogleSignInStub;
  config: MobileGoogleConfig;
  sheet: FollowingAuthSheet;
  secrets: MemorySecretStore;
  time: ManualTime;
  logs: string[];
  file: string;
  keepsAccessToken: boolean;
}

export const useGoogleAppWorld = (): GoogleAppWorld => {
  const cleanups: Cleanups = [];
  const state = {} as WorldState;

  beforeEach(async () => {
    state.sheet = new FollowingAuthSheet();
    const time = new ManualTime();
    const mailbox = createGoogleMailbox(testInfra.greenmail);
    const stub = await startGoogleSignInStub({
      email: mailbox.email,
      subject: 'google-sub-7',
      issueAccessToken: () =>
        state.keepsAccessToken
          ? Promise.resolve(mailbox.account.password)
          : mailbox.issueAccessToken(),
      clientId: GOOGLE_TEST_CLIENT_ID,
      now: () => time.now(),
    });
    cleanups.push(
      () => stub.close(),
      () => mailbox.remove(),
    );
    Object.assign(state, {
      mailbox,
      stub,
      config: googleTestConfig(stub),
      secrets: new MemorySecretStore(),
      time,
      logs: [],
      file: tempDatabaseFile(cleanups),
      keepsAccessToken: false,
    });
  });

  afterEach(async () => {
    state.sheet.release();
    const failures: unknown[] = [];
    for (const cleanup of cleanups.splice(0).reverse()) {
      await Promise.resolve()
        .then(cleanup)
        .catch((error: unknown) => failures.push(error));
    }
    expect(failures).toEqual([]);
  });

  const start = async ({ configured = true, before }: GoogleAppOptions = {}) => {
    const restoreSockets = routeCommonJsSocketsToShims();
    const connection = startGoogleCore({ ...state, configured });
    let stopped = false;
    const stop = async (): Promise<void> => {
      if (stopped) {
        return;
      }
      stopped = true;
      await releaseRenderedApps();
      await connection.shutdown();
      restoreSockets();
    };
    cleanups.push(stop);
    await connection.ready;
    const client = createLocalMailClient(connection.bridge);
    await before?.(client);
    const google = coreGoogleSignIn(connection.bridge);
    const queryClient = await renderApp(client, testServices(client, { google }));
    return { client, queryClient, stop };
  };

  return {
    get mailbox() {
      return state.mailbox;
    },
    get stub() {
      return state.stub;
    },
    get sheet() {
      return state.sheet;
    },
    get secrets() {
      return state.secrets;
    },
    get time() {
      return state.time;
    },
    get logs() {
      return state.logs;
    },
    cleanups,
    start,
    storedTexts: () =>
      [state.file, `${state.file}-wal`, `${state.file}-shm`]
        .filter((path) => existsSync(path))
        .map((path) => readFileSync(path).toString('latin1')),
    keepAccessToken: () => {
      state.keepsAccessToken = true;
    },
  };
};
