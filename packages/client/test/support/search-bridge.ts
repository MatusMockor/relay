import type { ServerSearchHit, ServerSearchRequest, ServerSearchResponse } from '@relay/shared';
import type { IpcResult, RelayBridge } from '@relay/shared/ipc';

export type SearchAnswer = (
  request: ServerSearchRequest,
  earlier: readonly ServerSearchRequest[],
) => Promise<IpcResult<ServerSearchResponse>>;

export interface SearchBridge {
  readonly bridge: RelayBridge;
  readonly requests: readonly ServerSearchRequest[];
}

export const answerWith = (
  requestId: string,
  hit: ServerSearchHit,
): Promise<IpcResult<ServerSearchResponse>> =>
  Promise.resolve({ ok: true, data: { requestId, status: 'ok', hits: [hit] } });

export const searchBridge = (answer: SearchAnswer): SearchBridge => {
  const requests: ServerSearchRequest[] = [];
  const bridge: RelayBridge = {
    invoke: (channel, ...args) => {
      if (channel !== 'local.search.server') {
        return Promise.reject(new Error(`unexpected channel ${channel}`));
      }
      const request = args[0] as ServerSearchRequest;
      const earlier = [...requests];
      requests.push(request);
      return answer(request, earlier) as Promise<IpcResult<never>>;
    },
    subscribe: () => () => undefined,
  };
  return { bridge, requests };
};
