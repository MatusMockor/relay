import type { AuthBrowseResult } from '../../src/protocol/platform-call';
import type { TokenGrant, TokenHttpResponse } from '../../src/protocol/token-grant';
import type { AuthBrowser, TokenEndpoint } from '../../src/rn/google-platform';

export interface BrowseRecord {
  readonly flightId: string;
  readonly url: string;
  readonly redirectUri: string;
  readonly ephemeral: boolean;
}

export class HeldAuthBrowser implements AuthBrowser {
  readonly browses: BrowseRecord[] = [];
  readonly dismissed: string[] = [];
  readonly events: string[] = [];
  private readonly open = new Map<string, (result: AuthBrowseResult) => void>();

  constructor(private readonly settleOnDismiss = true) {}

  browse(
    flightId: string,
    url: string,
    redirectUri: string,
    ephemeral: boolean,
  ): Promise<AuthBrowseResult> {
    this.browses.push({ flightId, url, redirectUri, ephemeral });
    this.events.push(`browse ${flightId}`);
    return new Promise((resolve) => {
      this.open.set(flightId, resolve);
    });
  }

  dismiss(flightId: string): Promise<void> {
    this.dismissed.push(flightId);
    this.events.push(`dismiss ${flightId}`);
    if (this.settleOnDismiss) {
      this.settle(flightId, { type: 'cancel' });
    }
    return Promise.resolve();
  }

  settle(flightId: string, result: AuthBrowseResult): void {
    this.open.get(flightId)?.(result);
    this.open.delete(flightId);
  }
}

export class RecordingTokenEndpoint implements TokenEndpoint {
  readonly grants: TokenGrant[] = [];
  private readonly replies: unknown[] = [];

  answer(reply: unknown): void {
    this.replies.push(reply);
  }

  post(grant: TokenGrant): Promise<TokenHttpResponse> {
    this.grants.push(grant);
    return Promise.resolve(
      (this.replies.shift() ?? { status: 500, body: null }) as TokenHttpResponse,
    );
  }
}
