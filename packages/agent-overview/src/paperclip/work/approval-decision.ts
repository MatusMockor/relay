import type { AgentWorkDecision } from '@relay/shared/domain';
import { unsupportedWork } from '../../work/agent-work-error';
import type { DecisionHandler } from './decision-handler';
import type { PaperclipApproval } from './paperclip-work-schemas';
import { withStoredLineBreaks } from './stored-text';
import { approvalRequestId } from './task-requests';

const APPROVAL_PREFIX = 'approval:';

const noteOf = (reason: string | undefined): string | undefined => reason?.trim() || undefined;

const holdsMyNote = (decision: AgentWorkDecision, { decisionNote }: PaperclipApproval): boolean =>
  decision.kind !== 'reject' ||
  (decisionNote ?? '') === withStoredLineBreaks(noteOf(decision.reason) ?? '');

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
      await writes.resolveApproval(approval.id, 'reject', noteOf(decision.reason));
      return;
    }
    throw unsupportedWork();
  },
  landed: async ({ input, reads }) => {
    const expected = input.decision.kind === 'accept' ? 'approved' : 'rejected';
    return (await reads.approvals(input.ref.issueId)).some(
      (approval) =>
        input.requestId.startsWith(`${APPROVAL_PREFIX}${approval.id}:`) &&
        approval.status === expected &&
        holdsMyNote(input.decision, approval),
    );
  },
};
