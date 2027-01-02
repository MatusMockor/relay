import { type DeskReply, type DeskRoute, ok, refused, route } from './desk-reply';
import type { DeskState } from './desk-state';
import { BOARD, type DeskComment, type DeskIssue } from './paperclip-issue';
import { paperclipSearch } from './paperclip-search';

const NO_ISSUE = refused(404, 'Issue not found');

const shownIssue = (issue: DeskIssue) => ({
  id: issue.id,
  companyId: issue.companyId,
  identifier: issue.identifier,
  title: issue.title,
  description: issue.description,
  status: issue.status,
  priority: issue.priority,
  conversationAgentId: null,
  assigneeAgentId: issue.assigneeAgentId,
  assigneeUserId: issue.assigneeUserId,
  createdByAgentId: null,
  createdByUserId: issue.createdByUserId,
  executionState: null,
  reviewAttention: null,
  documentSummaries: issue.documents.map(({ body: _body, ...summary }) => summary),
  createdAt: issue.createdAt,
  startedAt: issue.createdAt,
  updatedAt: issue.updatedAt,
});

const shownComment = (
  { hidesRequestIds }: DeskState,
  { clientRequestId, ...comment }: DeskComment,
) => ({ ...comment, clientRequestId: hidesRequestIds ? null : clientRequestId });

const pageOf = <Item>(items: readonly Item[], params: URLSearchParams): readonly Item[] => {
  const offset = Number(params.get('offset') ?? 0);
  return items.slice(offset, offset + Number(params.get('limit') ?? 50));
};

const commentsPage = (issue: DeskIssue, params: URLSearchParams) => {
  const isNewestFirst = params.get('order') !== 'asc';
  const ordered = isNewestFirst ? [...issue.comments].reverse() : issue.comments;
  const from = ordered.findIndex(({ id }) => id === params.get('after'));
  return ordered.slice(Math.max(0, from)).slice(0, Number(params.get('limit') ?? 50));
};

const companyReads = (state: DeskState): DeskRoute[] => [
  route('GET', 'auth/get-session', () =>
    ok({ session: { id: 'session', userId: BOARD }, user: { id: BOARD, name: 'Board' } }),
  ),
  route('GET', 'companies', () =>
    ok(state.companies.map(({ agents: _agents, ...company }) => company)),
  ),
  route('GET', 'companies/:id/agents', (_request, [companyId = '']) =>
    ok(state.company(companyId)?.agents ?? []),
  ),
  route('GET', 'companies/:id/live-runs', (_request, [companyId = '']) =>
    ok(
      state
        .runsOf(companyId)
        .filter(({ finishedAt }) => finishedAt === null)
        .map((run) => ({ ...run, agentName: state.agent(run.agentId)?.name ?? null })),
    ),
  ),
  route('GET', 'companies/:id/heartbeat-runs', ({ params }, [companyId = '']) => {
    const runs = state
      .runsOf(companyId)
      .map(({ issueId, ...run }) => ({ ...run, contextSnapshot: { issueId } }));
    return ok(pageOf(runs, params));
  }),
  route('GET', 'companies/:id/attention', (_request, [companyId = '']) =>
    ok({ items: state.cardsOf(companyId), nextCursor: null }),
  ),
  route('GET', 'companies/:id/decisions', () => ok([])),
  route('GET', 'companies/:id/issues', ({ params }, [companyId = '']) => {
    const wanted = (params.get('q') ?? '').toLowerCase();
    const newestFirst = state
      .issuesOf(companyId)
      .filter(({ identifier, title }) => `${identifier} ${title}`.toLowerCase().includes(wanted))
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
      .map(({ id, identifier, title, status, updatedAt }) => ({
        id,
        identifier,
        title,
        status,
        updatedAt,
      }));
    return ok(pageOf(newestFirst, params));
  }),
  route('GET', 'heartbeat-runs/:id', (_request, [runId = '']) => {
    const issue = state.issues.find(({ runs }) => runs.some(({ id }) => id === runId));
    const run = state.run(runId);
    return run === undefined || issue === undefined
      ? refused(404, 'Heartbeat run not found')
      : ok({ ...run, contextSnapshot: { issueId: issue.id } });
  }),
];

const issueReads = (state: DeskState): DeskRoute[] => {
  const read = (path: string, answer: (issue: DeskIssue, params: URLSearchParams) => DeskReply) =>
    route('GET', path, ({ params }, [reference = '']) => {
      const issue = state.issue(reference);
      return issue === undefined ? NO_ISSUE : answer(issue, params);
    });
  return [
    read('issues/:id', (issue) => ok(shownIssue(issue))),
    read('issues/:id/comments', (issue, params) =>
      ok(commentsPage(issue, params).map((comment) => shownComment(state, comment))),
    ),
    read('issues/:id/documents', ({ documents }) => ok(documents)),
    read('issues/:id/interactions', ({ interactions }) => ok(interactions)),
    read('issues/:id/approvals', () => ok([])),
    read('issues/:id/tree-control/state', () => ok({ activePauseHold: null })),
    read('issues/:id/attachments', ({ files }) =>
      ok(files.map(({ content: _content, ...file }) => file)),
    ),
    read('issues/:id/live-runs', ({ runs }) =>
      ok(runs.filter(({ finishedAt }) => finishedAt === null)),
    ),
    read('issues/:id/runs', ({ id: contextIssueId, runs }) =>
      ok(runs.map(({ id, ...run }) => ({ runId: id, contextIssueId, ...run }))),
    ),
    route('GET', 'issues/:id/comments/:id', (_request, [reference = '', commentId]) => {
      const comment = state.issue(reference)?.comments.find(({ id }) => id === commentId);
      return comment === undefined
        ? refused(404, 'Comment not found')
        : ok(shownComment(state, comment));
    }),
    route('GET', 'issues/:id/documents/:id', (_request, [reference = '', key]) => {
      const document = state.issue(reference)?.documents.find((item) => item.key === key);
      return document === undefined ? refused(404, 'Document not found') : ok(document);
    }),
    route('GET', 'attachments/:id/content', (_request, [fileId]) => {
      const file = state.issues.flatMap(({ files }) => files).find(({ id }) => id === fileId);
      return file === undefined ? refused(404, 'Attachment not found') : ok(file.content);
    }),
  ];
};

export const paperclipReads = (state: DeskState): DeskRoute[] => [
  paperclipSearch(state),
  ...companyReads(state),
  ...issueReads(state),
];
