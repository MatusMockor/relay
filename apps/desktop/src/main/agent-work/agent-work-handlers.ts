import { NotImplementedError } from '@relay/engine';
import type { IpcInvokeHandlers, IpcStreamHandlers } from '@relay/local-runtime/ipc';
import type { AgentWorkService } from './agent-work-service';

export interface AgentWorkHandlerDeps {
  readonly work: AgentWorkService;
}

const DONE = { ok: true } as const;

export const createAgentWorkInvokeHandlers = ({
  work,
}: AgentWorkHandlerDeps): IpcInvokeHandlers => ({
  'local.agentWork.earlier': ({ ref, before }) =>
    work.use(ref.source, (source, signal) => source.earlier(ref, before, signal)),
  'local.agentWork.document': ({ ref, key }) =>
    work.use(ref.source, (source, signal) => source.document(ref, key, signal)),
  'local.agentWork.openFile': () => Promise.reject(new NotImplementedError('openFile')),
  'local.agentWork.reply': (input) =>
    work.use(input.ref.source, (source, signal) => source.reply(input, signal)),
  'local.agentWork.decide': (input) =>
    work.use(input.ref.source, (source, signal) => source.decide(input, signal)),
  'local.agentWork.stop': async ({ ref }) => {
    await work.use(ref.source, (source, signal) => source.stop(ref, signal));
    return DONE;
  },
  'local.agentWork.resumeAgent': async ({ ref }) => {
    await work.use(ref.source, (source, signal) => source.resumeAgent(ref, signal));
    return DONE;
  },
  'local.agentWork.targets': () => work.targets(),
  'local.agentWork.start': (input) =>
    work.use(input.work.source, (source, signal) => source.start(input, signal)),
  'local.agentWork.resolveLink': ({ ref, path }) =>
    work.use(ref.source, (source, signal) => source.resolveLink(ref, path, signal)),
});

export const createAgentWorkStreamHandlers = ({
  work,
}: AgentWorkHandlerDeps): IpcStreamHandlers => ({
  'local.agentWork.watch': (ref, signal) => work.watch(ref, signal),
});
