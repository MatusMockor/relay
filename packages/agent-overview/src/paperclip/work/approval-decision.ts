import { unsupportedWork } from '../../work/agent-work-error';
import type { DecisionHandler } from './decision-handler';
import { approvalRequestId } from './task-requests';

const APPROVAL_PREFIX = 'approval:';

export const approvalDecision: DecisionHandler = {
  prefix: APPROVAL_PREFIX,
  send: async ({ input, writes }, task) => {
    const { decision, requestId } = input;
    const approval = task.approvals.find((candidate) => approvalRequestId(candidate) === requestId);
    if (approval === undefined) {
      throw unsupportedWork();
    }
    if (decision.kind === 'accept') {
      await writes.resolveApproval(approval.id, 'approve');
      return;
    }
    if (decision.kind === 'reject') {
      await writes.resolveApproval(approval.id, 'reject', decision.reason?.trim() || undefined);
      return;
    }
    throw unsupportedWork();
  },
  landed: async ({ input, reads }) => {
    const expected = input.decision.kind === 'accept' ? 'approved' : 'rejected';
    return (await reads.approvals(input.ref.issueId)).some(
      ({ id, status }) =>
        input.requestId.startsWith(`${APPROVAL_PREFIX}${id}:`) && status === expected,
    );
  },
};
