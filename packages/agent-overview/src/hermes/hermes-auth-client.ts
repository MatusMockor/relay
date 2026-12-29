import type { HermesAgentConfig } from '@relay/shared/domain';
import { AgentSourceError } from '../core/agent-source-error';
import { withoutTrailingSlash } from '../core/url-segment';
import { AllowlistTransport } from '../http/allowlist-transport';
import type { HttpReply, HttpTransport } from '../http/http-transport';
import { parseJson, parseReply } from '../http/parse-reply';
import type { HermesCredentials } from './hermes-credentials';
import { HermesTicketSchema, HermesTokenReplySchema } from './hermes-schemas';

const SERVICE = 'Hermes';
const SIGN_IN_AGAIN = 'Prihlásenie do Hermes už neplatí. Prihlás sa znova v nastaveniach.';

export interface HermesAuthorizationRequest {
  readonly redirectUri: string;
  readonly codeChallenge: string;
  readonly state: string;
}

export interface HermesGrant {
  readonly code: string;
  readonly codeVerifier: string;
}

export const hermesUrl = (baseUrl: string, path: string): URL =>
  new URL(`${withoutTrailingSlash(baseUrl)}${path}`);

const escapePath = (path: string): string => path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export class HermesAuthClient {
  private readonly transport: HttpTransport;

  constructor(
    inner: HttpTransport,
    private readonly config: HermesAgentConfig,
  ) {
    const base = escapePath(hermesUrl(config.baseUrl, '').pathname.replace(/\/$/, ''));
    this.transport = new AllowlistTransport(inner, new URL(config.baseUrl).origin, [
      { method: 'POST', path: new RegExp(`^${base}/auth/native/(token|refresh)$`) },
      { method: 'POST', path: new RegExp(`^${base}/api/auth/ws-ticket$`) },
    ]);
  }

  authorizationUrl(request: HermesAuthorizationRequest): string {
    const url = hermesUrl(this.config.baseUrl, '/auth/native/authorize');
    url.search = new URLSearchParams({
      provider: this.config.signInProvider,
      code_challenge: request.codeChallenge,
      code_challenge_method: 'S256',
      redirect_uri: request.redirectUri,
      state: request.state,
    }).toString();
    return url.toString();
  }

  exchange(grant: HermesGrant, signal: AbortSignal): Promise<HermesCredentials> {
    return this.tokens(
      '/auth/native/token',
      { code: grant.code, code_verifier: grant.codeVerifier },
      signal,
    );
  }

  refresh(credentials: HermesCredentials, signal: AbortSignal): Promise<HermesCredentials> {
    return this.tokens(
      '/auth/native/refresh',
      { refresh_token: credentials.refreshToken, provider: credentials.provider },
      signal,
    );
  }

  async ticket(accessToken: string, signal: AbortSignal): Promise<string | null> {
    const reply = await this.post('/api/auth/ws-ticket', {}, signal, {
      authorization: `Bearer ${accessToken}`,
    });
    if (reply.status === 401) {
      return null;
    }
    return parseReply(parseJson(this.accepted(reply).text), HermesTicketSchema, SERVICE).ticket;
  }

  private async tokens(
    path: string,
    body: Readonly<Record<string, string>>,
    signal: AbortSignal,
  ): Promise<HermesCredentials> {
    const reply = await this.post(path, body, signal);
    if ([400, 401, 403].includes(reply.status)) {
      throw new AgentSourceError('signInRequired', SIGN_IN_AGAIN);
    }
    const tokens = parseReply(
      parseJson(this.accepted(reply).text),
      HermesTokenReplySchema,
      SERVICE,
    );
    return {
      baseUrl: this.config.baseUrl,
      provider: this.config.signInProvider,
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
    };
  }

  private post(
    path: string,
    body: Readonly<Record<string, string>>,
    signal: AbortSignal,
    headers: Readonly<Record<string, string>> = {},
  ): Promise<HttpReply> {
    return this.transport.send({
      method: 'POST',
      url: hermesUrl(this.config.baseUrl, path),
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal,
    });
  }

  private accepted(reply: HttpReply): HttpReply {
    if (reply.status < 200 || reply.status >= 300) {
      throw new AgentSourceError('offline', `Hermes odpovedal chybou ${String(reply.status)}.`);
    }
    return reply;
  }
}
