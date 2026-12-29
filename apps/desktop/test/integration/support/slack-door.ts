import type { ServerResponse } from 'node:http';
import { sendJson, type SlackStub, startStubServer } from '@relay/config/test-infra';

export interface SlackCall {
  readonly method: string;
  readonly params: Readonly<Record<string, string>>;
}

export type SlackWait = (call: SlackCall) => Promise<void>;

export interface SlackDoor {
  readonly url: string;
  reachable: boolean;
  wait: SlackWait;
  close(): Promise<void>;
}

const at = (slacks: readonly SlackStub[], authorization: string): SlackStub | undefined =>
  slacks.find(({ self }) =>
    [self.userToken, self.appToken].some((token) => authorization === `Bearer ${token}`),
  );

const relay = async (
  slack: SlackStub,
  path: string,
  init: RequestInit,
  response: ServerResponse,
): Promise<void> => {
  const answer = await fetch(`${slack.url}${path}`, init);
  const scopes = answer.headers.get('x-oauth-scopes');
  const retryAfter = answer.headers.get('retry-after');
  sendJson(response, answer.status, await answer.text(), {
    ...(scopes === null ? {} : { 'x-oauth-scopes': scopes }),
    ...(retryAfter === null ? {} : { 'retry-after': retryAfter }),
  });
};

export const openSlackDoor = async (slacks: readonly SlackStub[]): Promise<SlackDoor> => {
  const state = { reachable: true, wait: (() => Promise.resolve()) as SlackWait };
  const server = await startStubServer((request, body, response) => {
    const authorization = request.headers.authorization ?? '';
    const slack = at(slacks, authorization);
    const path = request.url ?? '/';
    if (!state.reachable || slack === undefined) {
      response.destroy();
      return;
    }
    const call = {
      method: path.replace('/api/', ''),
      params: Object.fromEntries(new URLSearchParams(body)),
    };
    const headers = { authorization, 'content-type': 'application/x-www-form-urlencoded' };
    void state
      .wait(call)
      .then(() => relay(slack, path, { method: 'POST', headers, body }, response))
      .catch(() => response.destroy());
  });
  return Object.assign(state, { url: server.url, close: () => server.close() });
};
