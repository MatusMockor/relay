import type { ServerSearchHit, ServerSearchRequest, ServerSearchResponse } from '@relay/shared';
import type { IpcResult, RelayBridge } from '@relay/shared/ipc';

export interface FlakySearchBridge {
  readonly bridge: RelayBridge;
  readonly requests: readonly ServerSearchRequest[];
}

const answerOf = (
  request: ServerSearchRequest,
  hit: ServerSearchHit,
): IpcResult<ServerSearchResponse> => ({
  ok: true,
  data: { requestId: request.requestId, status: 'ok', hits: [hit] },
});

export const flakySearchBridge = (hit: ServerSearchHit): FlakySearchBridge => {
  const requests: ServerSearchRequest[] = [];
  const bridge: RelayBridge = {
    invoke: (channel, ...args) => {
      if (channel !== 'local.search.server') {
        return Promise.reject(new Error(`unexpected channel ${channel}`));
      }
      const request = args[0] as ServerSearchRequest;
      requests.push(request);
      if (requests.length === 1) {
        return Promise.reject(new Error('transport closed'));
      }
      return Promise.resolve(answerOf(request, hit)) as Promise<IpcResult<never>>;
    },
    subscribe: () => () => undefined,
  };
  return { bridge, requests };
};
