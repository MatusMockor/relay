import { NotImplementedError } from '@relay/engine';
import type { IpcInvokeHandlers, IpcStreamHandlers } from '@relay/local-runtime/ipc';
import type { AgentWorkReads } from './agent-work-reads';
import type { AgentWorkTargetReader } from './agent-work-targets';
import type { AgentWorkWrites } from './agent-work-writes';
import type { OpenRuns } from './open-runs';
import type { ReceivedFileOpener } from './received-file-opener';

export interface AgentWorkHandlerDeps {
  readonly runs: Pick<OpenRuns, 'watch'>;
  readonly reads: AgentWorkReads;
  readonly writes: AgentWorkWrites;
  readonly targets: AgentWorkTargetReader;
}

const DONE = { ok: true } as const;

export const createAgentWorkInvokeHandlers = (
  { reads, writes, targets }: AgentWorkHandlerDeps,
  opener?: ReceivedFileOpener,
): IpcInvokeHandlers => ({
  'local.agentWork.earlier': ({ ref, before }) => reads.earlier(ref, before),
  'local.agentWork.document': ({ ref, key }) => reads.document(ref, key),
  'local.agentWork.resolveLink': ({ ref, path }) => reads.resolveLink(ref, path),
  'local.agentWork.targets': (input) => targets.read(input?.source),
  'local.agentWork.search': (input) => reads.search(input),
  'local.agentWork.reply': (input) => writes.reply(input),
  'local.agentWork.decide': (input) => writes.decide(input),
  'local.agentWork.retry': (input) => writes.retry(input),
  'local.agentWork.start': (input) => writes.start(input),
  'local.agentWork.openFile': async ({ ref, fileId }) => {
    if (opener === undefined) {
      throw new NotImplementedError('Opening files of agents');
    }
    await opener.open(await reads.file(ref, fileId));
    return DONE;
  },
  'local.agentWork.stop': async (input) => {
    await writes.stop(input);
    return DONE;
  },
  'local.agentWork.resumeAgent': async (input) => {
    await writes.resumeAgent(input);
    return DONE;
  },
});

export const createAgentWorkStreamHandlers = ({
  runs,
}: AgentWorkHandlerDeps): IpcStreamHandlers => ({
  'local.agentWork.watch': (ref, signal) => runs.watch(ref, signal),
});
