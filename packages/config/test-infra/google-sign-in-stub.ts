import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  type GoogleIdentity,
  type GoogleRefreshBehavior,
  type GoogleSignInBehavior,
  type GoogleSignInState,
  type GoogleSignInStubOptions,
  handleAuth,
  handleToken,
} from './google-sign-in-handlers';
import { parseJsonOrNull, readBody, sendJson } from './stub-http';

export type {
  GoogleAuthBehavior,
  GoogleIdentity,
  GoogleRefreshBehavior,
  GoogleSignInBehavior,
  GoogleSignInStubOptions,
  GoogleTokenBehavior,
} from './google-sign-in-handlers';
export { type AuthRedirectResult, followAuthRedirect } from './follow-auth-redirect';

export interface GoogleSignInStub {
  readonly url: string;
  readonly authUrl: string;
  readonly tokenUrl: string;
  readonly behavior: GoogleSignInBehavior;
  readonly grants: readonly string[];
  readonly tokenForms: readonly Readonly<Record<string, string>>[];
  readonly secrets: readonly string[];
  readonly sinkRequests: number;
  readonly tokenRequests: number;
  readonly redirectsServed: number;
  setIdentity(identity: GoogleIdentity): void;
  setRefresh(refresh: GoogleRefreshBehavior): void;
  pause(): Promise<void>;
  resume(): Promise<void>;
  close(): Promise<void>;
}

const BEHAVIOR_VALUES: Readonly<Record<keyof GoogleSignInBehavior, readonly string[]>> = {
  auth: ['approve', 'deny', 'tamper-state'],
  token: ['answer', 'redirect'],
  refresh: ['approve', 'reject', 'echo'],
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const applyControl = (behavior: GoogleSignInBehavior, raw: string): boolean => {
  const body = parseJsonOrNull(raw);
  if (!isRecord(body)) {
    return false;
  }
  const entries = Object.entries(body);
  const valid = entries.every(([key, value]) =>
    Object.entries(BEHAVIOR_VALUES).some(
      ([name, allowed]) => name === key && typeof value === 'string' && allowed.includes(value),
    ),
  );
  if (valid) {
    Object.assign(behavior, body);
  }
  return valid;
};

const controlView = (state: GoogleSignInState) => ({
  behavior: state.behavior,
  grants: state.grants,
  sinkRequests: state.sinkRequests,
  tokenRequests: state.tokenRequests,
  redirectsServed: state.redirectsServed,
});

const handleControl = (
  state: GoogleSignInState,
  method: string,
  raw: string,
  response: ServerResponse,
) => {
  if (method === 'POST' && !applyControl(state.behavior, raw)) {
    sendJson(response, 400, { error: 'invalid_control' });
    return;
  }
  sendJson(response, 200, controlView(state));
};

const route = async (
  state: GoogleSignInState,
  request: IncomingMessage,
  response: ServerResponse,
) => {
  const raw = await readBody(request);
  const method = request.method ?? 'GET';
  const url = new URL(request.url ?? '/', 'http://127.0.0.1');
  if (method === 'GET' && url.pathname === '/auth') {
    handleAuth(state, url, response);
    return;
  }
  if (method === 'POST' && url.pathname === '/token') {
    await handleToken(state, raw, response);
    return;
  }
  if (url.pathname === '/sink') {
    state.sinkRequests += 1;
    sendJson(response, 200, { error: 'sink' });
    return;
  }
  if (state.options.control === true && url.pathname === '/control') {
    handleControl(state, method, raw, response);
    return;
  }
  sendJson(response, 404, { error: 'not_found' });
};

const listen = async (state: GoogleSignInState, port: number): Promise<Server> => {
  const server = createServer((request, response) => {
    route(state, request, response).catch(() => {
      if (response.headersSent) {
        response.destroy();
        return;
      }
      sendJson(response, 500, { error: 'server_error' });
    });
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      server.off('error', reject);
      resolve();
    });
  });
  return server;
};

const closeServer = (server: Server): Promise<void> =>
  new Promise<void>((resolve) => {
    server.closeAllConnections();
    server.close(() => {
      resolve();
    });
  });

export const startGoogleSignInStub = async (
  options: GoogleSignInStubOptions,
): Promise<GoogleSignInStub> => {
  const state: GoogleSignInState = {
    options,
    behavior: { auth: 'approve', token: 'answer', refresh: 'approve' },
    identity: null,
    codes: new Map(),
    refreshTokens: new Set(),
    grants: [],
    tokenForms: [],
    secrets: [],
    sinkRequests: 0,
    tokenRequests: 0,
    redirectsServed: 0,
  };
  let server: Server | null = await listen(state, options.port ?? 0);
  const { port } = server.address() as AddressInfo;
  const url = `http://127.0.0.1:${String(port)}`;
  const pause = async (): Promise<void> => {
    const running = server;
    server = null;
    await (running === null ? Promise.resolve() : closeServer(running));
  };
  return {
    url,
    authUrl: `${url}/auth`,
    tokenUrl: `${url}/token`,
    behavior: state.behavior,
    grants: state.grants,
    tokenForms: state.tokenForms,
    secrets: state.secrets,
    get sinkRequests() {
      return state.sinkRequests;
    },
    get tokenRequests() {
      return state.tokenRequests;
    },
    get redirectsServed() {
      return state.redirectsServed;
    },
    setIdentity: (identity) => {
      state.identity = identity;
    },
    setRefresh: (refresh) => {
      state.behavior.refresh = refresh;
    },
    pause,
    resume: async () => {
      server ??= await listen(state, port);
    },
    close: pause,
  };
};
