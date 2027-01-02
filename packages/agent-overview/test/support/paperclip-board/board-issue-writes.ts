import { z } from 'zod';
import { addOwnerComment, commentRefusal, type SpokenComment } from './board-comments';
import {
  type BoardIssue,
  type BoardReply,
  type BoardRoute,
  fail,
  invalid,
  ok,
  storedLines,
} from './board-types';
import type { PaperclipBoard } from './paperclip-board';
import { ME } from './paperclip-board';

const StatusSchema = z.enum([
  'backlog',
  'todo',
  'in_progress',
  'in_review',
  'done',
  'blocked',
  'cancelled',
]);
const AttachmentIdsSchema = z.array(z.uuid()).max(20).optional();

const ChangeSchema = z.object({
  status: StatusSchema.optional(),
  assigneeAgentId: z.string().min(1).nullish(),
  assigneeUserId: z.string().min(1).nullish(),
  comment: z.string().min(1).transform(storedLines).optional(),
  commentClientRequestId: z.uuid().optional(),
  attachmentIds: AttachmentIdsSchema,
});
type Change = z.infer<typeof ChangeSchema>;

const CommentSchema = z.object({
  body: z.string().min(1),
  clientRequestId: z.uuid().optional(),
  attachmentIds: AttachmentIdsSchema,
});

const StalledDecisionSchema = z.strictObject({
  action: z.enum(['approve', 'request_changes', 'send_back']),
  note: z.string().min(1).transform(storedLines).optional(),
});

const NewIssueSchema = z.object({
  title: z.string().optional(),
  description: z.string().nullish(),
  status: StatusSchema.default('todo'),
  priority: z.string(),
  workMode: z.string(),
  assigneeAgentId: z.uuid(),
  allowDuplicate: z.boolean().default(false),
  idempotencyKey: z.string().min(1).max(255),
});

const DUPLICATE_WINDOW_MS = 48 * 60 * 60_000;

const normalized = (title: string): string => title.trim().replace(/\s+/g, ' ').toLowerCase();

const REOPENED_BY_COMMENT = new Set(['done', 'cancelled', 'blocked']);

const isMyStage = ({ executionState }: BoardIssue): boolean =>
  executionState?.status === 'pending' && executionState.currentParticipant?.userId === ME;

const changeRefusal = (
  board: PaperclipBoard,
  issue: BoardIssue,
  change: Change,
): BoardReply | null => {
  const agent = board.agents.find(({ id }) => id === change.assigneeAgentId);
  if (change.assigneeAgentId && agent === undefined) {
    return fail(404, 'Agent not found');
  }
  if (change.assigneeAgentId && agent?.status === 'terminated') {
    return fail(409, 'Cannot assign work to terminated agents');
  }
  const willHaveAgent = change.assigneeAgentId ?? issue.assigneeAgentId;
  const willHaveUser =
    change.assigneeUserId === undefined ? issue.assigneeUserId : change.assigneeUserId;
  if (change.assigneeAgentId && willHaveAgent && willHaveUser) {
    return fail(422, 'Issue can only have one assignee');
  }
  if (change.status === 'done' && issue.reviewPolicy === 'human_denied') {
    return fail(403, 'Review policy does not allow this actor', 'review_policy_denied');
  }
  if (change.attachmentIds !== undefined && change.comment === undefined) {
    return fail(400, 'Attachment ids require a comment');
  }
  if (!isMyStage(issue) || change.status === undefined || change.comment !== undefined) {
    return null;
  }
  return fail(422, 'Approving a review or approval stage requires a comment.');
};

const applyStage = (issue: BoardIssue, status: string): string => {
  const stage = issue.executionState;
  if (stage === null || !isMyStage(issue)) {
    return status;
  }
  if (status === 'done') {
    stage.status = 'completed';
    return status;
  }
  if (status !== 'in_progress') {
    issue.executionState = null;
    return status;
  }
  stage.status = 'changes_requested';
  issue.assigneeAgentId = stage.returnAssignee?.agentId ?? null;
  issue.assigneeUserId = null;
  return status;
};

export const issueWriteRoutes = (board: PaperclipBoard): BoardRoute[] => {
  const apply = (issue: BoardIssue, change: Change): void => {
    const before = { status: issue.status, agent: issue.assigneeAgentId };
    if (change.assigneeAgentId !== undefined) {
      issue.assigneeAgentId = change.assigneeAgentId;
    }
    if (change.assigneeUserId !== undefined) {
      issue.assigneeUserId = change.assigneeUserId;
    }
    const isReopened =
      change.status === undefined &&
      change.comment !== undefined &&
      issue.assigneeAgentId !== null &&
      REOPENED_BY_COMMENT.has(issue.status);
    const status = isReopened ? 'todo' : change.status;
    if (status !== undefined) {
      issue.status = applyStage(issue, status);
    }
    board.close(issue);
    if (issue.status === 'done' || issue.status === 'backlog') {
      return;
    }
    if (issue.assigneeAgentId !== before.agent) {
      board.wake(issue.assigneeAgentId, 'issue_assigned');
      return;
    }
    if (issue.status !== before.status) {
      board.wake(issue.assigneeAgentId, 'issue_status_changed');
      return;
    }
    if (change.comment !== undefined) {
      board.wake(issue.assigneeAgentId, 'issue_commented');
    }
  };

  return [
    {
      method: 'PATCH',
      path: /^\/api\/issues\/([^/]+)$/,
      handle: ({ ids, json }) => {
        const issue = board.issue(ids[0] ?? '');
        const { data: change } = ChangeSchema.safeParse(json);
        if (change === undefined) {
          return invalid();
        }
        if (issue === undefined) {
          return fail(404, 'Issue not found');
        }
        if (issue.conversationAgentId !== null && change.comment !== undefined) {
          return fail(422, 'Use the comments endpoint for conversation messages');
        }
        const spoken: SpokenComment | null =
          change.comment === undefined
            ? null
            : {
                body: change.comment,
                clientRequestId: change.commentClientRequestId,
                attachmentIds: change.attachmentIds,
              };
        const refusal =
          changeRefusal(board, issue, change) ??
          (spoken === null ? null : commentRefusal(board, issue, spoken));
        if (refusal !== null) {
          return refusal;
        }
        apply(issue, change);
        const comment = spoken === null ? null : addOwnerComment(board, issue, spoken);
        board.touch(issue.id);
        return ok({ ...issue, ...(comment === null ? {} : { comment }) });
      },
    },
    {
      method: 'POST',
      path: /^\/api\/issues\/([^/]+)\/comments$/,
      handle: ({ ids, json }) => {
        const issue = board.issue(ids[0] ?? '');
        const { data: spoken } = CommentSchema.safeParse(json);
        if (spoken === undefined) {
          return invalid();
        }
        if (issue === undefined) {
          return fail(404, 'Issue not found');
        }
        const refusal = commentRefusal(board, issue, spoken);
        if (refusal !== null) {
          return refusal;
        }
        board.wake(issue.conversationAgentId ?? issue.assigneeAgentId, 'issue_commented');
        return ok(addOwnerComment(board, issue, spoken), 201);
      },
    },
    {
      method: 'POST',
      path: /^\/api\/issues\/([^/]+)\/stalled-review-decision$/,
      handle: ({ ids, json }) => {
        const issue = board.issue(ids[0] ?? '');
        const { data: decision } = StalledDecisionSchema.safeParse(json);
        if (decision === undefined) {
          return invalid();
        }
        if (issue === undefined) {
          return fail(404, 'Issue not found');
        }
        if (!board.isStalled(issue)) {
          return fail(409, 'Issue is no longer a stalled review');
        }
        const comment =
          decision.note === undefined
            ? null
            : addOwnerComment(board, issue, { body: decision.note });
        issue.status = decision.action === 'approve' ? 'done' : 'todo';
        board.touch(issue.id);
        return ok({ issue, comment, wakeQueued: false });
      },
    },
    {
      method: 'POST',
      path: /^\/api\/companies\/([^/]+)\/issues$/,
      handle: ({ ids, json }) => {
        const { data: work } = NewIssueSchema.safeParse(json);
        if (work === undefined) {
          return invalid();
        }
        const known = board.issues.find(
          ({ idempotencyKey }) => idempotencyKey === work.idempotencyKey,
        );
        if (known !== undefined) {
          return ok({ ...known, deduplicated: true, deduplicationReason: 'idempotency_key' });
        }
        const { title, allowDuplicate } = work;
        const similar = board.issues.find(
          (issue) =>
            title !== undefined &&
            !allowDuplicate &&
            !['done', 'cancelled'].includes(issue.status) &&
            Date.parse(board.now()) - Date.parse(issue.createdAt) < DUPLICATE_WINDOW_MS &&
            normalized(issue.title) === normalized(title),
        );
        if (similar !== undefined) {
          return ok({ ...similar, deduplicated: true, deduplicationReason: 'recent_open_title' });
        }
        const issue = board.addIssue({
          companyId: ids[0] ?? '',
          title: work.title ?? (work.description ?? '').slice(0, 60),
          description: work.description ?? null,
          status: work.status,
          priority: work.priority,
          assigneeAgentId: work.assigneeAgentId,
          idempotencyKey: work.idempotencyKey,
          startedAt: null,
        });
        if (issue.status !== 'backlog') {
          board.wake(issue.assigneeAgentId, 'issue_assigned');
        }
        return ok(issue, 201);
      },
    },
  ];
};
