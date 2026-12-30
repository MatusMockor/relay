import { createOAuthState, createPkcePair } from '@relay/mail-core';
import type { z } from 'zod';
import { AgentSourceError } from '../core/agent-source-error';
import type { HttpReply, HttpTransport } from '../http/http-transport';
import { parseJson, parseReply } from '../http/parse-reply';
import type { T3Credentials } from './t3-credentials';
import { T3DecisionSchema, T3RegisteredClientSchema, T3TokenSchema } from './t3-schemas';
import { createT3AuthTransport } from './t3-transport';

const REDIRECT_URI = 'http://127.0.0.1/callback';
const READ_SCOPE = 'orchestration:read';

const SIGN_OUT_TIMEOUT_MS = 5_000;

interface T3Request {
  readonly mcpUrl: string;
  readonly signal: AbortSignal;
}

export interface T3SignInInput extends T3Request {
  readonly pairingCode: string;
}

const signInFailed = (message: string): AgentSourceError =>
  new AgentSourceError('signInRequired', message);

export class T3SignIn {
  constructor(
    private readonly transport: HttpTransport,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async signIn(input: T3SignInInput): Promise<T3Credentials> {
    const transport = createT3AuthTransport(this.transport, input.mcpUrl);
    const send = <Schema extends z.ZodType>(
      path: string,
      body: string,
      type: string,
      schema: Schema,
      refusal: string,
    ) => this.send(transport, input, { path, body, type, refusal }, schema);
    const pkce = createPkcePair();
    const state = createOAuthState();
    const client = await send(
      'register',
      JSON.stringify({ client_name: 'Relay', redirect_uris: [REDIRECT_URI] }),
      'application/json',
      T3RegisteredClientSchema,
      'T3 Code odmietol pripojenie Relay.',
    );
    const decision = await send(
      'decision',
      JSON.stringify({
        authorization: {
          response_type: 'code',
          client_id: client.client_id,
          redirect_uri: REDIRECT_URI,
          code_challenge: pkce.codeChallenge,
          code_challenge_method: pkce.codeChallengeMethod,
          state,
          resource: input.mcpUrl,
        },
        decision: { _tag: 'pairing-code', access: 'read-only', code: input.pairingCode },
      }),
      'application/json',
      T3DecisionSchema,
      'Párovací kód neplatí alebo už bol použitý.',
    );
    const token = await send(
      'token',
      new URLSearchParams({
        grant_type: 'authorization_code',
        code: this.codeFrom(decision.redirectTo, state),
        redirect_uri: REDIRECT_URI,
        client_id: client.client_id,
        code_verifier: pkce.codeVerifier,
        resource: input.mcpUrl,
      }).toString(),
      'application/x-www-form-urlencoded',
      T3TokenSchema,
      'T3 Code nedokončil prihlásenie.',
    );
    if (token.scope.trim() !== READ_SCOPE) {
      await this.revoke(transport, input, token.access_token);
      throw signInFailed('Kód povoľuje aj zmeny. Vytvor v T3 Code kód len na čítanie.');
    }
    return {
      mcpUrl: input.mcpUrl,
      accessToken: token.access_token,
      expiresAt: new Date(this.now().getTime() + token.expires_in * 1000).toISOString(),
    };
  }

  async signOut(credentials: T3Credentials): Promise<void> {
    const { mcpUrl, accessToken } = credentials;
    const input = { mcpUrl, signal: AbortSignal.timeout(SIGN_OUT_TIMEOUT_MS) };
    await this.revoke(createT3AuthTransport(this.transport, mcpUrl), input, accessToken);
  }

  private async send<Schema extends z.ZodType>(
    transport: HttpTransport,
    input: T3Request,
    step: { path: string; body: string; type: string; refusal: string },
    schema: Schema,
  ): Promise<z.output<Schema>> {
    const reply = await this.post(transport, input, step);
    if (reply.status >= 500) {
      throw new AgentSourceError('offline', `T3 Code odpovedal chybou ${String(reply.status)}.`);
    }
    if (reply.status >= 300) {
      throw signInFailed(step.refusal);
    }
    return parseReply(parseJson(reply.text), schema, 'T3 Code');
  }

  private post(
    transport: HttpTransport,
    input: T3Request,
    step: { path: string; body: string; type: string },
  ): Promise<HttpReply> {
    return transport.send({
      method: 'POST',
      url: new URL(`/oauth/mcp/${step.path}`, input.mcpUrl),
      headers: { 'content-type': step.type },
      body: step.body,
      signal: input.signal,
    });
  }

  private codeFrom(redirectTo: string, state: string): string {
    const params = new URL(redirectTo).searchParams;
    const code = params.get('code');
    if (code === null || params.get('state') !== state) {
      throw signInFailed('T3 Code nepovolil prihlásenie.');
    }
    return code;
  }

  private revoke(transport: HttpTransport, input: T3Request, token: string) {
    return this.post(transport, input, {
      path: 'revoke',
      body: new URLSearchParams({ token }).toString(),
      type: 'application/x-www-form-urlencoded',
    }).catch(() => undefined);
  }
}
