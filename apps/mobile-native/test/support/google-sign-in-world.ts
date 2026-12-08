import { request } from 'node:http';
import { followAuthRedirect } from '@relay/config/test-infra';
import type { ManualTime, MemorySecretStore } from '@relay/local-runtime/testing';
import type { CoreConnection } from '@relay/mobile-core';
import { createDevTrust } from '@relay/react-native-node/sockets';
import { TEST_TRUST_PINS } from '@relay/react-native-node/testing';
import { googleIosRedirectUri, type MobileGoogleConfig } from '@relay/shared/domain';
import { nodeOpSqlite } from '@relay/store-sqlite/testing';
import { openOpSqliteDatabase } from '@relay/store-sqlite/op-sqlite';
import { WebBrowserResultType, type WebBrowserAuthSessionResult } from 'expo-web-browser';
import type { TokenPost } from '../../modules/relay-worker-glue/token-post';
import { runInProcessCore } from '../../src/core/run-in-process-core';
import { type AuthSessionBrowser, ExpoAuthBrowser } from '../../src/platform/expo-auth-browser';
import { NativeTokenEndpoint } from '../../src/platform/native-token-endpoint';
import { gmailRoutes } from './google-mailbox';
import { memoryPlatform } from './memory-platform';

export const GOOGLE_TEST_CLIENT_ID = '000000000000-relaye2e.apps.googleusercontent.com';

export const googleTestConfig = (stub: {
  readonly authUrl: string;
  readonly tokenUrl: string;
}): MobileGoogleConfig => ({
  clientId: GOOGLE_TEST_CLIENT_ID,
  redirectUri: googleIosRedirectUri(GOOGLE_TEST_CLIENT_ID),
  authEndpoint: stub.authUrl,
  tokenEndpoint: stub.tokenUrl,
  ephemeralSession: true,
});

export class FollowingAuthSheet implements AuthSessionBrowser {
  readonly openings: string[] = [];
  closesSheet = false;

  openAuthSessionAsync = async (
    url: string,
    redirectUrl?: string | null,
  ): Promise<WebBrowserAuthSessionResult> => {
    this.openings.push(url);
    if (this.closesSheet || typeof redirectUrl !== 'string') {
      return { type: WebBrowserResultType.CANCEL };
    }
    const outcome = await followAuthRedirect(url, redirectUrl);
    return outcome.type === 'success' ? outcome : { type: WebBrowserResultType.CANCEL };
  };

  dismissAuthSession = (): void => undefined;
}

export const nodeTokenPost: TokenPost = (url, body, timeoutMs) =>
  new Promise((resolve) => {
    const call = request(
      url,
      {
        method: 'POST',
        agent: false,
        timeout: timeoutMs,
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
      },
      (response) => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => chunks.push(chunk));
        response.on('end', () => {
          resolve({ status: response.statusCode ?? 0, body: Buffer.concat(chunks).toString() });
        });
      },
    );
    call.on('timeout', () => {
      call.destroy();
      resolve({ failure: 'timeout' });
    });
    call.on('error', () => {
      resolve({ failure: 'network' });
    });
    call.end(body);
  });

export interface GoogleCoreSetup {
  readonly file: string;
  readonly secrets: MemorySecretStore;
  readonly time: ManualTime;
  readonly sheet: FollowingAuthSheet;
  readonly config: MobileGoogleConfig;
  readonly configured: boolean;
  readonly logs: string[];
}

export const startGoogleCore = (setup: GoogleCoreSetup): CoreConnection =>
  runInProcessCore(
    memoryPlatform(
      createDevTrust(TEST_TRUST_PINS),
      setup.logs,
      setup.secrets,
      {
        authBrowser: new ExpoAuthBrowser(setup.config, setup.sheet),
        tokenEndpoint: new NativeTokenEndpoint(setup.config, nodeTokenPost),
      },
      gmailRoutes(),
    ),
    (onQueueStall) => openOpSqliteDatabase(nodeOpSqlite(setup.file), { onQueueStall }),
    null,
    setup.configured ? { google: setup.config } : {},
    { clock: setup.time },
  );
