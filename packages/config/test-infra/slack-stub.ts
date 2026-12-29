import type { ServerResponse } from 'node:http';
import { SLACK_STUB_METHODS } from './slack-stub-methods';
import { type SlackStubSocket, startSlackStubSocket } from './slack-stub-socket';
import type {
  SlackStubFailure,
  SlackStubFileRequest,
  SlackStubRequest,
  SlackStubState,
} from './slack-stub-types';
import { sendJson, startStubServer } from './stub-http';

export type * from './slack-stub-types';
export type { SlackStubSocket } from './slack-stub-socket';

export interface SlackStub extends SlackStubState {
  readonly url: string;
  readonly apiUrl: string;
  readonly socket: SlackStubSocket;
  readonly requests: SlackStubRequest[];
  readonly fileRequests: SlackStubFileRequest[];
  requestsTo(method: string): SlackStubRequest[];
  failNext(method: string, failure: SlackStubFailure): void;
  close(): Promise<void>;
}

const createState = (): SlackStubState => ({
  team: { id: 'T0ACME', name: 'Acme', url: 'https://acme.slack.test/', icon: null },
  self: {
    userId: 'U0OWNER',
    userToken: 'xoxp-stub-owner',
    appToken: 'xapp-stub-owner',
    scopes: ['channels:read', 'channels:history', 'chat:write'],
  },
  users: [
    {
      id: 'U0OWNER',
      name: 'owner',
      real_name: 'Olívia Vlastná',
      profile: { display_name: 'Olívia', image_72: 'https://avatars.slack.test/owner.png' },
    },
  ],
  conversations: [],
  messages: new Map(),
  usergroups: [],
  emoji: {},
  files: new Map(),
  fileInfo: new Map(),
  notifiedTexts: [],
  readMarks: new Map(),
  searchMatches: [],
  pageSize: 1000,
  sentCount: 0,
  sentAtSeconds: 1_798_550_000,
});

const paramsOf = (raw: string): Record<string, string> =>
  Object.fromEntries(new URLSearchParams(raw));

export const startSlackStub = async (): Promise<SlackStub> => {
  const state = createState();
  const socket = await startSlackStubSocket(state.self.userId, state.team.id);
  const requests: SlackStubRequest[] = [];
  const fileRequests: SlackStubFileRequest[] = [];
  const failures = new Map<string, SlackStubFailure[]>();

  const answer = (request: SlackStubRequest): Record<string, unknown> => {
    const { userToken, appToken } = state.self;
    const opensSocket = request.method === 'apps.connections.open';
    if (request.authorization !== `Bearer ${opensSocket ? appToken : userToken}`) {
      return { ok: false, error: 'invalid_auth' };
    }
    if (opensSocket) {
      return { ok: true, url: socket.issueUrl() };
    }
    const handler = SLACK_STUB_METHODS[request.method];
    return handler?.(state, request.params) ?? { ok: false, error: 'unknown_method' };
  };

  const serveFile = (request: SlackStubFileRequest, response: ServerResponse): void => {
    fileRequests.push(request);
    const file = state.files.get(request.path);
    if (file === undefined) {
      sendJson(response, 404, {});
      return;
    }
    if (file.redirectTo !== undefined) {
      response.writeHead(302, { location: file.redirectTo });
      response.end();
      return;
    }
    const authorized = request.authorization === `Bearer ${state.self.userToken}`;
    response.writeHead(200, { 'content-type': authorized ? file.contentType : 'text/html' });
    response.end(authorized ? file.body : '<html>Sign in</html>');
  };

  const serveMethod = (request: SlackStubRequest, response: ServerResponse): void => {
    requests.push(request);
    const failure = failures.get(request.method)?.shift();
    if (failure === 'hang') {
      return;
    }
    if (failure === 'lostReply') {
      answer(request);
      response.destroy();
      return;
    }
    if (failure !== undefined) {
      sendJson(response, failure.status, failure.body ?? {}, failure.headers);
      return;
    }
    sendJson(response, 200, answer(request), { 'x-oauth-scopes': state.self.scopes.join(',') });
  };

  const server = await startStubServer((incoming, raw, response) => {
    const { pathname } = new URL(incoming.url ?? '/', 'http://stub');
    const authorization = incoming.headers.authorization ?? null;
    if (pathname.startsWith('/files/')) {
      serveFile({ path: pathname, authorization }, response);
      return;
    }
    if (incoming.method !== 'POST' || !pathname.startsWith('/api/')) {
      sendJson(response, 404, { ok: false, error: 'not_found' });
      return;
    }
    const method = pathname.slice('/api/'.length);
    serveMethod({ method, authorization, params: paramsOf(raw), at: Date.now() }, response);
  });

  return Object.assign(state, {
    url: server.url,
    apiUrl: `${server.url}/api`,
    socket,
    requests,
    fileRequests,
    requestsTo: (method: string) => requests.filter((request) => request.method === method),
    failNext: (method: string, failure: SlackStubFailure) => {
      failures.set(method, [...(failures.get(method) ?? []), failure]);
    },
    close: async () => {
      await Promise.all([server.close(), socket.close()]);
    },
  });
};
