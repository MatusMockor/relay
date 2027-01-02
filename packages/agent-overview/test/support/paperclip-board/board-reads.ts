import type { PaperclipBoard } from './paperclip-board';
import { ME } from './paperclip-board';
import {
  type BoardCall,
  type BoardIssue,
  type BoardReply,
  type BoardRoute,
  fail,
  ok,
} from './board-types';

const MAX_COMMENTS = 500;
const MAX_DECISIONS = 100;
const LIVE = new Set(['queued', 'running']);

export const readRoutes = (board: PaperclipBoard): BoardRoute[] => {
  const issueRoute = (
    resource: string,
    read: (issue: BoardIssue, call: BoardCall) => BoardReply,
  ): BoardRoute => ({
    method: 'GET',
    path: new RegExp(`^/api/issues/([^/]+)${resource}$`),
    handle: (call) => {
      const issue = board.issue(call.ids[0] ?? '');
      return issue === undefined ? fail(404, 'Issue not found') : read(issue, call);
    },
  });
  const ofIssue = <Item extends { issueId: string }>(items: readonly Item[], issue: BoardIssue) =>
    items.filter(({ issueId }) => issueId === issue.id);

  return [
    {
      method: 'GET',
      path: /^\/api\/auth\/get-session$/,
      handle: () =>
        ok({
          session: { id: `paperclip:local:${ME}`, userId: ME },
          user: { id: ME, name: 'Board' },
        }),
    },
    issueRoute('', (issue) => {
      const { isHeld: _isHeld, idempotencyKey: _idempotencyKey, ...shown } = issue;
      return ok({
        ...shown,
        documentSummaries: ofIssue(board.documents, issue).map(
          ({ body: _body, ...summary }) => summary,
        ),
        workProducts: ofIssue(board.files, issue)
          .filter(({ createdByAgentId }) => createdByAgentId !== null)
          .map(({ id }) => ({ id, type: 'artifact' })),
        ...(issue.status === 'in_review'
          ? { reviewAttention: { state: board.isStalled(issue) ? 'stalled' : 'covered' } }
          : {}),
      });
    }),
    issueRoute('/comments', (issue, { params }) => {
      const order = params.get('order') ?? 'desc';
      const limit = Number(params.get('limit') ?? MAX_COMMENTS);
      if (!['asc', 'desc'].includes(order) || !(limit >= 1)) {
        return fail(400, 'Invalid query value');
      }
      const ordered = ofIssue(board.comments, issue);
      if (order === 'desc') {
        ordered.reverse();
      }
      const after = params.get('after');
      const anchor = ordered.findIndex(({ id }) => id === after);
      if (after !== null && anchor === -1) {
        return ok([]);
      }
      return ok(
        ordered
          .slice(order === 'asc' && board.repeatsAnchor ? Math.max(anchor, 0) : anchor + 1)
          .slice(0, Math.min(limit, MAX_COMMENTS)),
      );
    }),
    issueRoute('/comments/([^/]+)', (issue, { ids }) => {
      const comment = ofIssue(board.comments, issue).find(({ id }) => id === ids[1]);
      return comment === undefined ? fail(404, 'Comment not found') : ok(comment);
    }),
    issueRoute('/documents', (issue) => ok(ofIssue(board.documents, issue))),
    issueRoute('/documents/([^/]+)', (issue, { ids }) => {
      const document = ofIssue(board.documents, issue).find(({ key }) => key === ids[1]);
      return document === undefined ? fail(404, 'Document not found') : ok(document);
    }),
    issueRoute('/attachments', (issue) =>
      ok(
        ofIssue(board.files, issue)
          .map(({ bytes: _bytes, ...file }) => file)
          .reverse(),
      ),
    ),
    issueRoute('/interactions', (issue) => ok(ofIssue(board.interactions, issue))),
    issueRoute('/approvals', (issue) => ok(ofIssue(board.approvals, issue))),
    issueRoute('/live-runs', (issue) =>
      ok(ofIssue(board.runs, issue).filter(({ status }) => LIVE.has(status))),
    ),
    issueRoute('/runs', (issue) =>
      ok(
        ofIssue(board.runs, issue)
          .map(({ id, ...run }) => ({ contextIssueId: run.issueId, ...run, runId: id }))
          .reverse(),
      ),
    ),
    issueRoute('/tree-control/state', ({ id }) =>
      ok({
        activePauseHold: board.pausedTrees.has(id)
          ? { holdId: `hold-${id}`, rootIssueId: id, issueId: id, isRoot: true, mode: 'pause' }
          : null,
      }),
    ),
    {
      method: 'GET',
      path: /^\/api\/companies\/([^/]+)\/decisions$/,
      handle: ({ ids, params }) => {
        const limit = Number(params.get('limit') ?? 50);
        const status = params.get('status');
        return limit > MAX_DECISIONS
          ? fail(400, 'Invalid decision filters')
          : ok(
              board.decisions
                .filter((item) => item.companyId === ids[0] && (!status || item.status === status))
                .reverse()
                .slice(0, limit),
            );
      },
    },
    {
      method: 'GET',
      path: /^\/api\/attachments\/([^/]+)\/content$/,
      handle: ({ ids }) => {
        const file = board.files.find(({ id }) => id === ids[0]);
        return file === undefined
          ? fail(404, 'Attachment not found')
          : { status: 200, body: null, file };
      },
    },
  ];
};
