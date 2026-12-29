import { createHash, randomBytes } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { z } from 'zod';
import { readBody, sendEmpty, sendJson } from './http';
import type { FakeAccess } from './model';
import type { FakeT3State } from './state';

const RegisterSchema = z.object({
  client_name: z.string().min(1),
  redirect_uris: z.array(z.url()).min(1),
});

const DecisionSchema = z.object({
  authorization: z.object({
    response_type: z.literal('code'),
    client_id: z.string(),
    redirect_uri: z.string(),
    code_challenge: z.string().regex(/^[\w-]{43}$/),
    code_challenge_method: z.literal('S256'),
    state: z.string(),
    resource: z.string(),
  }),
  decision: z.object({
    _tag: z.literal('pairing-code'),
    access: z.enum(['read-only', 'approval-required', 'auto-accept-edits', 'auto', 'full-access']),
    code: z.string().min(1),
  }),
});

interface PendingCode {
  clientId: string;
  redirectUri: string;
  challenge: string;
  access: FakeAccess;
}

const scopeOf = (access: FakeAccess): string => {
  if (access === 'read-only') {
    return 'orchestration:read';
  }
  return 'orchestration:read orchestration:operate';
};

export class FakeT3OAuth {
  private readonly clients = new Map<string, string[]>();
  private readonly codes = new Map<string, PendingCode>();

  constructor(
    private readonly state: FakeT3State,
    private readonly origin: () => string,
  ) {}

  async handle(path: string, request: IncomingMessage, response: ServerResponse): Promise<void> {
    const body = (await readBody(request)).toString('utf8');
    if (path === '/oauth/mcp/register') {
      this.register(body, response);
      return;
    }
    if (path === '/oauth/mcp/decision') {
      this.decide(body, response);
      return;
    }
    if (path === '/oauth/mcp/token') {
      this.exchange(new URLSearchParams(body), response);
      return;
    }
    if (path === '/oauth/mcp/revoke') {
      this.state.sessions.delete(new URLSearchParams(body).get('token') ?? '');
      sendEmpty(response, 200);
      return;
    }
    sendEmpty(response, 404);
  }

  private register(body: string, response: ServerResponse): void {
    const parsed = RegisterSchema.safeParse(JSON.parse(body));
    if (!parsed.success) {
      sendJson(response, 400, {
        error: 'invalid_client_metadata',
        error_description: 'Invalid client metadata',
      });
      return;
    }
    const clientId = `client-${randomBytes(6).toString('hex')}`;
    this.clients.set(clientId, parsed.data.redirect_uris);
    sendJson(response, 201, {
      client_id: clientId,
      client_name: parsed.data.client_name,
      redirect_uris: parsed.data.redirect_uris,
      grant_types: ['authorization_code'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
    });
  }

  private decide(body: string, response: ServerResponse): void {
    const parsed = DecisionSchema.safeParse(JSON.parse(body));
    if (!parsed.success) {
      sendEmpty(response, 400);
      return;
    }
    const { authorization, decision } = parsed.data;
    const redirects = this.clients.get(authorization.client_id) ?? [];
    if (!redirects.includes(authorization.redirect_uri)) {
      this.refuse(response, 'The client is unknown.');
      return;
    }
    if (authorization.resource !== `${this.origin()}/mcp`) {
      this.refuse(response, 'The resource is not this server.');
      return;
    }
    if (!this.state.pairingCodes.delete(decision.code)) {
      this.refuse(response, 'The pairing code is invalid or expired.');
      return;
    }
    const code = randomBytes(12).toString('hex');
    this.codes.set(code, {
      clientId: authorization.client_id,
      redirectUri: authorization.redirect_uri,
      challenge: authorization.code_challenge,
      access: decision.access,
    });
    const redirect = new URL(authorization.redirect_uri);
    redirect.searchParams.set('code', code);
    redirect.searchParams.set('state', authorization.state);
    redirect.searchParams.set('iss', this.origin());
    sendJson(response, 200, { redirectTo: redirect.toString() });
  }

  private refuse(response: ServerResponse, message: string): void {
    sendJson(response, 400, { _tag: 'AuthMcpApprovalError', message });
  }

  private exchange(form: URLSearchParams, response: ServerResponse): void {
    const code = form.get('code') ?? '';
    const pending = this.codes.get(code);
    this.codes.delete(code);
    const challenge = createHash('sha256')
      .update(form.get('code_verifier') ?? '')
      .digest('base64url');
    const accepted =
      pending !== undefined &&
      form.get('grant_type') === 'authorization_code' &&
      form.get('client_id') === pending.clientId &&
      form.get('redirect_uri') === pending.redirectUri &&
      form.get('resource') === `${this.origin()}/mcp` &&
      challenge === pending.challenge;
    if (!accepted) {
      sendJson(response, 400, {
        error: 'invalid_grant',
        error_description: 'The authorization code is invalid or expired.',
      });
      return;
    }
    const session = this.state.issueSession(pending.access);
    sendJson(response, 200, {
      access_token: session.token,
      token_type: 'Bearer',
      expires_in: this.state.sessionTtlSeconds,
      scope: scopeOf(pending.access),
    });
  }
}
