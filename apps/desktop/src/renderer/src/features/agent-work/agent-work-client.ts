import { unwrap } from '@relay/client/local';
import type {
  AgentWorkDecisionInput,
  AgentWorkDocument,
  AgentWorkEvent,
  AgentWorkPage,
  AgentWorkRef,
  AgentWorkReplyInput,
  AgentWorkResumeInput,
  AgentWorkRetryInput,
  AgentWorkSearch,
  AgentWorkSearchInput,
  AgentWorkSourceKind,
  AgentWorkStartInput,
  AgentWorkStopInput,
  AgentWorkTargets,
  AgentWorkWrite,
  ApiErrorBody,
  OkResponse,
  RelayBridge,
} from '@relay/shared';

export interface AgentWorkClient {
  watch(
    ref: AgentWorkRef,
    listener: (event: AgentWorkEvent) => void,
    onClosed: (error: ApiErrorBody | null) => void,
  ): () => void;
  earlier(ref: AgentWorkRef, before: string): Promise<AgentWorkPage>;
  document(ref: AgentWorkRef, key: string): Promise<AgentWorkDocument>;
  openFile(ref: AgentWorkRef, fileId: string): Promise<OkResponse>;
  reply(input: AgentWorkReplyInput): Promise<AgentWorkWrite<null>>;
  decide(input: AgentWorkDecisionInput): Promise<AgentWorkWrite<null>>;
  stop(input: AgentWorkStopInput): Promise<OkResponse>;
  resumeAgent(input: AgentWorkResumeInput): Promise<OkResponse>;
  retry(input: AgentWorkRetryInput): Promise<AgentWorkWrite<null>>;
  search(input: AgentWorkSearchInput): Promise<AgentWorkSearch>;
  targets(source?: AgentWorkSourceKind): Promise<AgentWorkTargets>;
  start(input: AgentWorkStartInput): Promise<AgentWorkWrite<AgentWorkRef>>;
  resolveLink(ref: AgentWorkRef, path: string): Promise<AgentWorkRef | null>;
}

export const createAgentWorkClient = (bridge: RelayBridge): AgentWorkClient => ({
  watch: (ref, listener, onClosed) =>
    bridge.subscribe(
      'local.agentWork.watch',
      {
        onEvent: listener,
        onEnd: () => {
          onClosed(null);
        },
        onError: onClosed,
      },
      ref,
    ),
  earlier: (ref, before) => unwrap(bridge.invoke('local.agentWork.earlier', { ref, before })),
  document: (ref, key) => unwrap(bridge.invoke('local.agentWork.document', { ref, key })),
  openFile: (ref, fileId) => unwrap(bridge.invoke('local.agentWork.openFile', { ref, fileId })),
  reply: (input) => unwrap(bridge.invoke('local.agentWork.reply', input)),
  decide: (input) => unwrap(bridge.invoke('local.agentWork.decide', input)),
  stop: (input) => unwrap(bridge.invoke('local.agentWork.stop', input)),
  resumeAgent: (input) => unwrap(bridge.invoke('local.agentWork.resumeAgent', input)),
  retry: (input) => unwrap(bridge.invoke('local.agentWork.retry', input)),
  search: (input) => unwrap(bridge.invoke('local.agentWork.search', input)),
  targets: (source) =>
    unwrap(bridge.invoke('local.agentWork.targets', source === undefined ? undefined : { source })),
  start: (input) => unwrap(bridge.invoke('local.agentWork.start', input)),
  resolveLink: (ref, path) => unwrap(bridge.invoke('local.agentWork.resolveLink', { ref, path })),
});
