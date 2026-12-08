import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  createGoogleMailbox,
  GOOGLE_TEST_CLIENT_ID,
  type GoogleMailbox,
  type GoogleSignInStub,
  googleTestConfig,
  startGoogleSignInStub,
  testInfra,
} from '@relay/config/test-infra';
import { ManualTime } from '@relay/local-runtime/testing';
import type { RawSocketFactory } from '@relay/react-native-node/sockets';
import { routeNodeSocketsToShims } from '@relay/react-native-node/testing';
import {
  type MailAccount,
  type MobileGoogleConfig,
  type OAuthCredentials,
  OAuthCredentialsSchema,
} from '@relay/shared/domain';
import { openDatabase } from '@relay/store-sqlite';
import { afterAll, afterEach, beforeAll, beforeEach, expect } from 'vitest';
import { type CoreHostHarness, startCoreHostHarness } from './core-host-harness';
import { FetchTokenEndpoint, gmailRoutes, RedirectAuthBrowser } from './google-sign-in-fixture';
import { HeldSecretStore } from './held-secret-store';
import { createTestPlatform } from './platform-services';

export interface GoogleSignInWorld {
  readonly mailbox: GoogleMailbox;
  readonly stub: GoogleSignInStub;
  readonly config: MobileGoogleConfig;
  readonly browser: RedirectAuthBrowser;
  readonly secrets: HeldSecretStore;
  readonly time: ManualTime;
  readonly databasePath: () => string;
  readonly start: (
    google?: MobileGoogleConfig | null,
    socketFactory?: RawSocketFactory,
  ) => CoreHostHarness;
  readonly storedCredentials: (account: MailAccount) => Promise<OAuthCredentials | null>;
  readonly leakedSecrets: (harness: CoreHostHarness) => Promise<readonly string[]>;
}

interface WorldState {
  mailbox: GoogleMailbox;
  stub: GoogleSignInStub;
  config: MobileGoogleConfig;
  browser: RedirectAuthBrowser;
  secrets: HeldSecretStore;
  time: ManualTime;
  directory: string;
}

export const signIn = (harness: CoreHostHarness) =>
  harness.connection.bridge.invoke('oauth.google.authorize', { mode: 'local' });

export const signedIn = async (harness: CoreHostHarness): Promise<MailAccount> => {
  const result = await signIn(harness);
  expect(result).toMatchObject({ ok: true, data: { mode: 'local' } });
  return result.ok && result.data.mode === 'local' ? result.data.account : ({} as MailAccount);
};

export const useGoogleSignInWorld = (): GoogleSignInWorld => {
  const cleanups: (() => Promise<void> | void)[] = [];
  let restoreSockets: () => void = () => undefined;
  const state = {} as WorldState;

  beforeAll(() => {
    restoreSockets = routeNodeSocketsToShims();
  });

  afterAll(() => {
    restoreSockets();
  });

  beforeEach(async () => {
    const time = new ManualTime();
    const mailbox = createGoogleMailbox(testInfra.greenmail);
    const stub = await startGoogleSignInStub({
      email: mailbox.email,
      subject: 'google-sub-7',
      issueAccessToken: () => mailbox.issueAccessToken(),
      clientId: GOOGLE_TEST_CLIENT_ID,
      now: () => time.now(),
    });
    const directory = await mkdtemp(join(tmpdir(), 'relay-google-'));
    Object.assign(state, {
      mailbox,
      stub,
      config: googleTestConfig(stub),
      browser: new RedirectAuthBrowser(),
      secrets: new HeldSecretStore(),
      time,
      directory,
    });
    cleanups.push(
      () => rm(directory, { recursive: true, force: true }),
      () => mailbox.remove(),
      () => stub.close(),
    );
  });

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  const databasePath = (): string => join(state.directory, 'relay.sqlite');

  const databaseContents = (): Promise<Buffer[]> =>
    Promise.all(
      [databasePath(), `${databasePath()}-wal`, `${databasePath()}-shm`]
        .filter((file) => existsSync(file))
        .map((file) => readFile(file)),
    );

  return {
    get mailbox() {
      return state.mailbox;
    },
    get stub() {
      return state.stub;
    },
    get config() {
      return state.config;
    },
    get browser() {
      return state.browser;
    },
    get secrets() {
      return state.secrets;
    },
    get time() {
      return state.time;
    },
    databasePath,
    start: (google = state.config, socketFactory) => {
      const platform = createTestPlatform(state.secrets, {
        authBrowser: state.browser,
        tokenEndpoint: new FetchTokenEndpoint(state.config),
      });
      const harness = startCoreHostHarness({
        platform,
        openDatabase: () => openDatabase(databasePath(), { transactionScope: 'explicit' }),
        routes: gmailRoutes(),
        clock: state.time,
        logLevel: 'debug',
        ...(google === null ? {} : { google }),
        ...(socketFactory === undefined ? {} : { socketFactory }),
      });
      cleanups.push(() => harness.close());
      return harness;
    },
    storedCredentials: async (account) => {
      const raw = await state.secrets.get(`credentials/${account.id}`);
      const parsed = OAuthCredentialsSchema.safeParse(JSON.parse(raw ?? 'null'));
      expect(parsed.success).toBe(true);
      return parsed.success ? parsed.data : null;
    },
    leakedSecrets: async (harness) => {
      const contents = await databaseContents();
      return state.stub.secrets.filter(
        (secret) =>
          contents.some((content) => content.includes(secret)) ||
          harness.logs.some((line) => line.includes(secret)),
      );
    },
  };
};
