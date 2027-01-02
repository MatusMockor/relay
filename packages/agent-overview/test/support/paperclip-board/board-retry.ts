import { z } from 'zod';
import { type BoardRoute, fail, invalid, ok } from './board-types';
import type { PaperclipBoard } from './paperclip-board';

const RETRYABLE = new Set(['failed', 'timed_out']);
const LIVE = new Set(['queued', 'running']);

const WakeSchema = z.object({
  source: z.enum(['timer', 'assignment', 'on_demand', 'automation']).default('on_demand'),
  triggerDetail: z.enum(['manual', 'ping', 'callback', 'system']).optional(),
  reason: z.string().nullish(),
  failedRunId: z.uuid().optional(),
  forceFreshSession: z.boolean().default(false),
});

const skipped = (reason: string) =>
  ok({ status: 'skipped', reason, message: 'Wakeup was skipped.' }, 202);

export const retryRoutes = (board: PaperclipBoard): BoardRoute[] => [
  {
    method: 'POST',
    path: /^\/api\/agents\/([^/]+)\/wakeup$/,
    handle: ({ ids, json }) => {
      const agent = board.agents.find(({ id }) => id === ids[0]);
      const { data: wake } = WakeSchema.safeParse(json);
      if (wake === undefined) {
        return invalid();
      }
      if (agent === undefined) {
        return fail(404, 'Agent not found');
      }
      const isExact = wake.reason === 'retry_failed_run' && wake.source === 'on_demand';
      if (!isExact || wake.forceFreshSession) {
        return fail(400, 'An exact failed-run retry cannot override its execution context.');
      }
      const failed = board.runs.find(({ id }) => id === wake.failedRunId);
      if (failed === undefined || failed.agentId !== agent.id) {
        return fail(404, 'Failed run not found');
      }
      if (failed.errorCode === 'native_session_cleanup_quarantined') {
        return fail(409, 'The stopped native session requires cleanup.', failed.errorCode);
      }
      if (!RETRYABLE.has(failed.status)) {
        return fail(
          409,
          'Only a failed run or a verified eligible cancellation can start a new attempt.',
        );
      }
      if (board.issue(failed.issueId)?.assigneeAgentId !== agent.id) {
        return fail(409, 'The task is no longer assigned to this agent.');
      }
      if (agent.status === 'paused') {
        return fail(409, 'Agent is not invokable in its current state');
      }
      if (board.issue(failed.issueId)?.executionBlocker) {
        return skipped('execution_reconciliation_required');
      }
      if (board.pausedTrees.has(failed.issueId)) {
        return skipped('issue_tree_hold_active');
      }
      if (board.skipsWakes !== null) {
        return skipped(board.skipsWakes);
      }
      const known = board.runs.find(({ retryOfRunId }) => retryOfRunId === failed.id);
      if (known !== undefined) {
        return ok(known, 202);
      }
      const active = board.runs.find(
        ({ issueId, status }) => issueId === failed.issueId && LIVE.has(status),
      );
      if (active !== undefined) {
        return active.agentId === agent.id ? ok(active, 202) : skipped('issue_execution_deferred');
      }
      const retry = board.addRun(failed.issueId, {
        agentId: agent.id,
        status: 'queued',
        startedAt: null,
        retryOfRunId: failed.id,
      });
      return ok(retry, 202);
    },
  },
];
