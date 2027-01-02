import type { AgentWorkProblem } from '@relay/shared/domain';
import { AgentSourceError } from '../../core/agent-source-error';
import { AgentWorkError } from '../../work/agent-work-error';
import type { AgentWorkListener } from '../../work/agent-work-source';
import { toWorkDetail } from './task-detail';
import type { TaskReader } from './task-reader';
import type { UnsettledAttempts } from './unsettled-attempts';
import { paceAfter, paceAfterFailures, type WorkPace } from './work-pace';
import type { WorkPulse } from './work-pulse';

const QUIET_FAILURES = 1;

const problemOf = (error: AgentSourceError): AgentWorkProblem => ({
  code: error instanceof AgentWorkError && error.reason === 'notFound' ? 'notFound' : error.status,
  message: error.message,
});

export interface TaskWatcherDeps {
  readonly reader: TaskReader;
  readonly issueId: string;
  readonly pulse: WorkPulse;
  readonly pace: WorkPace;
  readonly attempts: UnsettledAttempts;
  readonly listener: AgentWorkListener;
}

export class TaskWatcher {
  private shown: string | null = null;
  private problem: string | null = null;
  private failures = 0;

  constructor(private readonly deps: TaskWatcherDeps) {}

  async run(signal: AbortSignal): Promise<void> {
    const { pulse, issueId } = this.deps;
    let shownBeat = pulse.beatOf(issueId);
    while (!signal.aborted) {
      const beat = pulse.beatOf(issueId);
      const delayMs = await this.turn(beat !== shownBeat, signal);
      shownBeat = beat;
      await pulse.rest(issueId, beat, delayMs, signal);
    }
  }

  private async turn(isFull: boolean, signal: AbortSignal): Promise<number> {
    try {
      return await this.show(isFull, signal);
    } catch (error) {
      if (signal.aborted) {
        return 0;
      }
      if (!(error instanceof AgentSourceError)) {
        throw error;
      }
      return this.explain(problemOf(error));
    }
  }

  private async show(isFull: boolean, signal: AbortSignal): Promise<number> {
    const { reader, pace, listener, attempts } = this.deps;
    const detail = attempts.withoutOffer(toWorkDetail(await reader.read(isFull)));
    if (signal.aborted) {
      return 0;
    }
    this.failures = 0;
    if (this.problem !== null) {
      this.problem = null;
      listener({ type: 'recovered' });
    }
    const content = JSON.stringify(detail);
    if (content !== this.shown) {
      this.shown = content;
      listener({ type: 'detail', detail });
    }
    return paceAfter(detail, pace);
  }

  private explain(problem: AgentWorkProblem): number {
    this.failures += 1;
    const isHiccup = this.shown !== null && this.failures <= QUIET_FAILURES;
    const content = JSON.stringify(problem);
    if (!isHiccup && content !== this.problem) {
      this.problem = content;
      this.deps.listener({ type: 'problem', problem });
    }
    return paceAfterFailures(this.failures, this.deps.pace);
  }
}
