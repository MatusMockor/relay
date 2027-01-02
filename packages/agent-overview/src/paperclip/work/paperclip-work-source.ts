import type {
  AgentWorkDocument,
  AgentWorkPage,
  AgentWorkSearch,
  AgentWorkUpload,
  AgentWorkWrite,
  PaperclipWorkRef,
  PaperclipWorkTarget,
} from '@relay/shared/domain';
import { z } from 'zod';
import type {
  AgentWorkDecisionOf,
  AgentWorkListener,
  AgentWorkReplyOf,
  AgentWorkResumeOf,
  AgentWorkRetryOf,
  AgentWorkSource,
  AgentWorkStartOf,
  AgentWorkStopOf,
} from '../../work/agent-work-source';
import { roleOf } from './agent-role';
import { decideCommand } from './decide-command';
import { readEarlier } from './earlier-entries';
import { resolveTaskLink } from './paperclip-task-link';
import type { PaperclipWorkHttp } from './paperclip-work-http';
import { PaperclipWorkReads } from './paperclip-work-reads';
import type { PaperclipTaskAgent } from './paperclip-work-schemas';
import { PaperclipWorkWrites } from './paperclip-work-writes';
import { replyCommand } from './reply-command';
import { ReplyCache } from './reply-cache';
import { isAvailable } from './responsible-agent';
import { retryCommand } from './retry-command';
import { startCommand } from './start-command';
import { resumeTaskAgent, stopTask } from './task-actions';
import { readDocument, readFile } from './task-contents';
import { TaskReader } from './task-reader';
import { searchTasks } from './task-search';
import { TaskWatcher } from './task-watcher';
import { UnsettledAttempts } from './unsettled-attempts';
import { UploadedFiles } from './uploaded-files';
import { WorkDelivery } from './work-delivery';
import type { WorkPace } from './work-pace';
import { WorkPulse } from './work-pulse';

const isOffered = (agent: PaperclipTaskAgent): boolean =>
  isAvailable(agent) && z.uuid().safeParse(agent.id).success;

export class PaperclipWorkSource implements AgentWorkSource<'paperclip'> {
  readonly kind = 'paperclip';
  private readonly pulse = new WorkPulse();
  private readonly delivery = new WorkDelivery();
  private readonly uploads = new UploadedFiles();
  private readonly attempts = new UnsettledAttempts();

  constructor(
    private readonly http: PaperclipWorkHttp,
    private readonly pace: WorkPace,
  ) {}

  watch(
    { issueId }: PaperclipWorkRef,
    listener: AgentWorkListener,
    signal: AbortSignal,
  ): Promise<void> {
    const reads = new PaperclipWorkReads(this.http, signal, new ReplyCache());
    const { pulse, pace, attempts } = this;
    const reader = new TaskReader(reads, issueId, { completeMs: pace.completeMs, now: Date.now });
    return new TaskWatcher({ reader, issueId, pulse, pace, attempts, listener }).run(signal);
  }

  earlier(ref: PaperclipWorkRef, before: string, signal: AbortSignal): Promise<AgentWorkPage> {
    return readEarlier(this.reads(signal), ref, before);
  }

  document(ref: PaperclipWorkRef, key: string, signal: AbortSignal): Promise<AgentWorkDocument> {
    return readDocument(this.reads(signal), ref, key);
  }

  file(ref: PaperclipWorkRef, fileId: string, signal: AbortSignal): Promise<AgentWorkUpload> {
    return readFile(this.reads(signal), ref, fileId);
  }

  reply(input: AgentWorkReplyOf<'paperclip'>, signal: AbortSignal): Promise<AgentWorkWrite<null>> {
    const command = replyCommand(input, this.deps(signal));
    return this.waking(input.ref, () =>
      this.delivery.run(input.requestKey, command, input.repeated),
    );
  }

  decide(
    input: AgentWorkDecisionOf<'paperclip'>,
    signal: AbortSignal,
  ): Promise<AgentWorkWrite<null>> {
    return this.waking(input.ref, () =>
      this.delivery.run(
        input.requestKey,
        decideCommand({ input, ...this.deps(signal) }),
        input.repeated,
      ),
    );
  }

  stop(input: AgentWorkStopOf<'paperclip'>, signal: AbortSignal): Promise<void> {
    const { reads, writes } = this.deps(signal);
    return this.waking(input.ref, () => stopTask(input, reads, writes));
  }

  resumeAgent(input: AgentWorkResumeOf<'paperclip'>, signal: AbortSignal): Promise<void> {
    const { reads, writes } = this.deps(signal);
    return this.waking(input.ref, () => resumeTaskAgent(input, reads, writes));
  }

  retry(input: AgentWorkRetryOf<'paperclip'>, signal: AbortSignal): Promise<AgentWorkWrite<null>> {
    const command = retryCommand(input, this.deps(signal));
    return this.waking(input.ref, () => this.delivery.run(input.requestKey, command));
  }

  search(query: string, signal: AbortSignal): Promise<AgentWorkSearch> {
    return searchTasks(this.reads(signal), query);
  }

  async targets(signal: AbortSignal): Promise<PaperclipWorkTarget[]> {
    const reads = this.reads(signal);
    const companies = (await reads.companies()).filter(({ status }) => status !== 'archived');
    return Promise.all(
      companies.map(async ({ id, name }) => ({
        companyId: id,
        name,
        agents: (await reads.agents(id)).filter(isOffered).map((agent) => ({
          id: agent.id,
          name: agent.name,
          paused: agent.status === 'paused',
          role: roleOf(agent),
        })),
      })),
    );
  }

  start(
    input: AgentWorkStartOf<'paperclip'>,
    signal: AbortSignal,
  ): Promise<AgentWorkWrite<PaperclipWorkRef>> {
    return this.delivery.run(input.requestKey, startCommand(input, this.deps(signal)));
  }

  resolveLink(
    ref: PaperclipWorkRef,
    path: string,
    signal: AbortSignal,
  ): Promise<PaperclipWorkRef | null> {
    return resolveTaskLink(path, ref, this.reads(signal));
  }

  private reads(signal: AbortSignal): PaperclipWorkReads {
    return new PaperclipWorkReads(this.http, signal);
  }

  private deps(signal: AbortSignal) {
    return {
      reads: this.reads(signal),
      writes: new PaperclipWorkWrites(this.http, signal),
      uploads: this.uploads,
      attempts: this.attempts,
    };
  }

  private async waking<Result>(
    { issueId }: PaperclipWorkRef,
    act: () => Promise<Result>,
  ): Promise<Result> {
    try {
      return await act();
    } finally {
      this.pulse.wake(issueId);
    }
  }
}
