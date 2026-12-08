import { createHash, randomBytes } from 'node:crypto';
import type { ServerResponse } from 'node:http';
import { sendJson } from './stub-http';

export type GoogleAuthBehavior = 'approve' | 'deny' | 'tamper-state';
export type GoogleTokenBehavior = 'answer' | 'redirect';
export type GoogleRefreshBehavior = 'approve' | 'reject' | 'echo';

export interface GoogleSignInBehavior {
  auth: GoogleAuthBehavior;
  token: GoogleTokenBehavior;
  refresh: GoogleRefreshBehavior;
}

export interface GoogleIdentity {
  readonly subject: string;
  readonly email: string;
}

export interface GoogleSignInStubOptions {
  readonly email: string;
  readonly subject: string;
  readonly issueAccessToken: () => Promise<string>;
  readonly clientId: string;
  readonly port?: number;
  readonly expiresInSeconds?: number;
  readonly control?: boolean;
  readonly now?: () => Date;
}

interface StoredCode {
  readonly challenge: string;
  readonly redirectUri: string;
  readonly clientId: string;
}

export interface GoogleSignInState {
  readonly options: GoogleSignInStubOptions;
  readonly behavior: GoogleSignInBehavior;
  identity: GoogleIdentity | null;
  readonly codes: Map<string, StoredCode>;
  readonly refreshTokens: Set<string>;
  readonly grants: string[];
  readonly tokenForms: Record<string, string>[];
  readonly secrets: string[];
  sinkRequests: number;
  tokenRequests: number;
  redirectsServed: number;
}

const GOOGLE_STUB_SCOPE = 'https://mail.google.com/ openid email';

const randomValue = (prefix: string): string => `${prefix}-${randomBytes(12).toString('hex')}`;

const s256 = (verifier: string): string =>
  createHash('sha256').update(verifier).digest('base64url');

const encodePart = (value: object): string =>
  Buffer.from(JSON.stringify(value)).toString('base64url');

const GOOGLE_ISSUER = 'https://accounts.google.com';

const idTokenOf = (state: GoogleSignInState, expiresInSeconds: number): string => {
  const issuedAt = Math.floor((state.options.now?.() ?? new Date()).getTime() / 1000);
  const { subject, email } = state.identity ?? state.options;
  return [
    encodePart({ alg: 'none' }),
    encodePart({
      sub: subject,
      email,
      email_verified: true,
      aud: state.options.clientId,
      iss: GOOGLE_ISSUER,
      iat: issuedAt,
      exp: issuedAt + expiresInSeconds,
    }),
    'sig',
  ].join('.');
};

const redirectTo = (response: ServerResponse, status: number, location: string): void => {
  response.writeHead(status, { location });
  response.end();
};

export const handleAuth = (state: GoogleSignInState, url: URL, response: ServerResponse): void => {
  const params = url.searchParams;
  const redirectUri = params.get('redirect_uri') ?? '';
  const challenge = params.get('code_challenge') ?? '';
  const flightState = params.get('state');
  const malformed =
    params.get('client_id') !== state.options.clientId ||
    params.get('code_challenge_method') !== 'S256' ||
    !URL.canParse(redirectUri) ||
    challenge === '' ||
    flightState === null;
  if (malformed) {
    sendJson(response, 400, { error: 'invalid_request' });
    return;
  }
  const target = new URL(redirectUri);
  target.searchParams.set('state', flightState);
  if (state.behavior.auth === 'deny') {
    target.searchParams.set('error', 'access_denied');
    redirectTo(response, 302, target.toString());
    return;
  }
  const code = randomValue('code');
  state.codes.set(code, { challenge, redirectUri, clientId: state.options.clientId });
  state.secrets.push(code);
  target.searchParams.set('code', code);
  if (state.behavior.auth === 'tamper-state') {
    target.searchParams.set('state', `${flightState}-x`);
  }
  redirectTo(response, 302, target.toString());
};

const issueTokens = async (
  state: GoogleSignInState,
  refresh: boolean,
): Promise<Record<string, unknown>> => {
  const accessToken = await state.options.issueAccessToken();
  state.secrets.push(accessToken);
  const common = {
    access_token: accessToken,
    expires_in: state.options.expiresInSeconds ?? 3600,
    token_type: 'Bearer',
    scope: GOOGLE_STUB_SCOPE,
  };
  if (refresh) {
    return common;
  }
  const refreshToken = randomValue('refresh');
  state.refreshTokens.add(refreshToken);
  state.secrets.push(refreshToken);
  return { ...common, refresh_token: refreshToken, id_token: idTokenOf(state, common.expires_in) };
};

const codeMatches = (state: GoogleSignInState, form: Record<string, string>): boolean => {
  const code = form.code ?? '';
  const stored = state.codes.get(code);
  state.codes.delete(code);
  return (
    stored !== undefined &&
    form.client_id === stored.clientId &&
    form.redirect_uri === stored.redirectUri &&
    s256(form.code_verifier ?? '') === stored.challenge
  );
};

const refreshMatches = (state: GoogleSignInState, form: Record<string, string>): boolean =>
  state.behavior.refresh === 'approve' &&
  form.client_id === state.options.clientId &&
  state.refreshTokens.has(form.refresh_token ?? '');

const grantAccepted = (state: GoogleSignInState, form: Record<string, string>): boolean => {
  if (form.grant_type === 'authorization_code') {
    return codeMatches(state, form);
  }
  return form.grant_type === 'refresh_token' && refreshMatches(state, form);
};

export const handleToken = async (
  state: GoogleSignInState,
  raw: string,
  response: ServerResponse,
): Promise<void> => {
  state.tokenRequests += 1;
  if (state.behavior.token === 'redirect') {
    state.redirectsServed += 1;
    redirectTo(response, 307, '/sink');
    return;
  }
  const form = Object.fromEntries(new URLSearchParams(raw));
  state.tokenForms.push(form);
  state.grants.push(form.grant_type ?? '');
  if (form.grant_type === 'refresh_token' && state.behavior.refresh === 'echo') {
    const echoed = form.refresh_token ?? '';
    sendJson(response, 400, { error: echoed, error_description: echoed });
    return;
  }
  if (!grantAccepted(state, form)) {
    sendJson(response, 400, { error: 'invalid_grant' });
    return;
  }
  sendJson(response, 200, await issueTokens(state, form.grant_type === 'refresh_token'));
};
