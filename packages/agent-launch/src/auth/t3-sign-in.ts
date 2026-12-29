import { createHash, randomBytes } from 'node:crypto';
import type { T3Session, T3SessionStore } from '../contract';
import type { Clock, T3GrantedMode } from '../ports';
import { parseMcpUrl } from '../t3/mcp-url';
import { T3McpClient } from '../t3/t3-mcp-client';
import { type IssuedToken, OAuthClient } from './oauth-client';
import { T3SignInError } from './t3-sign-in-error';

const REDIRECT_URI = 'http://127.0.0.1/callback';

export interface T3SignInOptions {
  mcpUrl: string;
  store: T3SessionStore;
  clock: Clock;
}

export interface T3SignInInput {
  pairingCode: string;
  access: T3GrantedMode;
  clientName: string;
}

export class T3SignIn {
  private readonly mcpUrl: URL;
  private readonly oauth: OAuthClient;

  constructor(private readonly options: T3SignInOptions) {
    this.mcpUrl = parseMcpUrl(options.mcpUrl);
    this.oauth = new OAuthClient(this.mcpUrl.origin);
  }

  async signIn(input: T3SignInInput): Promise<T3Session> {
    const signedInAt = this.options.clock.now().getTime();
    const issued = await this.authorize(input);
    try {
      const session: T3Session = {
        accessToken: issued.access_token,
        expiresAt: new Date(signedInAt + issued.expires_in * 1000).toISOString(),
        environmentId: await this.environmentId(issued.access_token),
        resource: this.mcpUrl.href,
        grantedMode: input.access,
      };
      await this.options.store.save(session);
      return session;
    } catch (error) {
      await this.oauth.revoke(issued.access_token).catch(() => undefined);
      throw error;
    }
  }

  private async authorize(input: T3SignInInput): Promise<IssuedToken> {
    const clientId = await this.oauth.register(input.clientName, REDIRECT_URI);
    const verifier = randomBytes(32).toString('base64url');
    const state = randomBytes(16).toString('base64url');
    const resource = this.mcpUrl.href;
    const redirect = await this.oauth.decide({
      authorization: {
        response_type: 'code',
        client_id: clientId,
        redirect_uri: REDIRECT_URI,
        code_challenge: createHash('sha256').update(verifier).digest('base64url'),
        code_challenge_method: 'S256',
        state,
        resource,
      },
      decision: { _tag: 'pairing-code', access: input.access, code: input.pairingCode.trim() },
    });
    return this.oauth.exchange({
      grant_type: 'authorization_code',
      code: this.readCode(redirect, state),
      redirect_uri: REDIRECT_URI,
      client_id: clientId,
      code_verifier: verifier,
      resource,
    });
  }

  private readCode(redirect: URL, state: string): string {
    const code = redirect.searchParams.get('code');
    const issuer = redirect.searchParams.get('iss');
    const trusted =
      redirect.searchParams.get('state') === state &&
      (issuer === null || issuer === this.mcpUrl.origin);
    if (code === null || !trusted) {
      throw new T3SignInError('protocol', 'The approval reply does not belong to this sign-in.');
    }
    return code;
  }

  private async environmentId(accessToken: string): Promise<string> {
    const client = new T3McpClient({
      mcpUrl: this.mcpUrl.href,
      tokens: { accessToken: () => Promise.resolve(accessToken) },
    });
    try {
      const links = await client.environmentLinks();
      return links.environmentId;
    } catch (cause) {
      throw new T3SignInError('protocol', 'T3 Code did not say which machine this is.', { cause });
    }
  }
}
