import { parseJsonOrNull } from '@relay/local-runtime';
import { z } from 'zod';
import { type DeskReply, type DeskRoute, refused, route } from './desk-reply';
import type { DeskState } from './desk-state';
import { deskRun } from './paperclip-issue';

const WakeupSchema = z.object({
  failedRunId: z.string(),
  reason: z.literal('retry_failed_run'),
  source: z.literal('on_demand').optional(),
  triggerDetail: z.literal('manual').optional(),
  idempotencyKey: z.string().nullish(),
});

const RETRIED: readonly string[] = ['failed', 'timed_out'];

const wakeUp = (state: DeskState, agentId: string, raw: string): DeskReply => {
  const { data } = WakeupSchema.safeParse(parseJsonOrNull(raw));
  if (data === undefined) {
    return refused(400, 'An exact failed-run retry cannot override its execution context.');
  }
  const issue = state.issues.find(({ runs }) => runs.some(({ id }) => id === data.failedRunId));
  const failed = issue?.runs.find(({ id }) => id === data.failedRunId);
  if (issue === undefined || failed?.agentId !== agentId) {
    return refused(404, 'Failed run not found');
  }
  if (!RETRIED.includes(failed.status)) {
    return refused(
      409,
      'Only a failed run or a verified eligible cancellation can start a new attempt.',
    );
  }
  if (issue.assigneeAgentId !== agentId) {
    return refused(409, 'The task is no longer assigned to this agent.');
  }
  const run = { ...deskRun(agentId, 'running', 0), retryOfRunId: failed.id };
  issue.runs.unshift(run);
  issue.updatedAt = new Date().toISOString();
  return { status: 202, body: run };
};

export const paperclipWakeup = (state: DeskState): DeskRoute =>
  route('POST', 'agents/:id/wakeup', ({ raw }, [agentId = '']) => wakeUp(state, agentId, raw));
