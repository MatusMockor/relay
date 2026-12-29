import {
  HermesAuthClient,
  type HermesCredentials,
  type HttpTransport,
} from '@relay/agent-overview';
import type { UrlOpener } from '@relay/local-runtime';
import { createOAuthState, createPkcePair } from '@relay/mail-core';
import type { HermesAgentConfig } from '@relay/shared/domain';
import { startLoopbackReceiver } from '../oauth/loopback-receiver';

const TIMEOUT_MS = 5 * 60_000;

export class HermesSignIn {
  constructor(
    private readonly transport: HttpTransport,
    private readonly opener: UrlOpener,
  ) {}

  async signIn(config: HermesAgentConfig, signal: AbortSignal): Promise<HermesCredentials> {
    const auth = new HermesAuthClient(this.transport, config);
    const pkce = createPkcePair();
    const state = createOAuthState();
    const receiver = await startLoopbackReceiver({
      expectedState: state,
      timeoutMs: TIMEOUT_MS,
      signal,
      service: 'Hermes',
      callbackPath: '/cb',
    });
    try {
      await this.opener.open(
        auth.authorizationUrl({
          redirectUri: receiver.redirectUri,
          codeChallenge: pkce.codeChallenge,
          state,
        }),
      );
      const code = await receiver.code;
      return await auth.exchange({ code, codeVerifier: pkce.codeVerifier }, signal);
    } finally {
      await receiver.close();
    }
  }
}
