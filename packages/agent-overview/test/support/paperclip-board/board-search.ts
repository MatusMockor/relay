import { type BoardIssue, type BoardRoute, fail, ok } from './board-types';
import type { PaperclipBoard } from './paperclip-board';

const MAX_LIMIT = 50;

export const searchRoutes = (board: PaperclipBoard): BoardRoute[] => {
  const textsOf = ({ id, title, description, identifier }: BoardIssue): string =>
    [
      title,
      description,
      identifier,
      ...board.comments.filter(({ issueId }) => issueId === id).map(({ body }) => body),
      ...board.documents.filter(({ issueId }) => issueId === id).map((item) => item.title),
    ].join('\n');

  return [
    {
      method: 'GET',
      path: /^\/api\/companies\/([^/]+)\/search$/,
      handle: ({ ids, params }) => {
        const query = (params.get('q') ?? '').toLowerCase();
        const limit = Number(params.get('limit') ?? 20);
        if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
          return fail(400, 'Invalid search query');
        }
        if (board.searchesLeft <= 0) {
          return fail(429, 'Search rate limit exceeded');
        }
        board.searchesLeft -= 1;
        const isFound = (text: string | null) => (text ?? '').toLowerCase().includes(query);
        const own = board.issues.filter(({ companyId }) => companyId === ids[0]);
        const issues = own
          .filter((issue) => isFound(textsOf(issue)))
          .map((issue) => ({
            id: issue.id,
            type: 'issue',
            score: isFound(issue.title) ? 100 : 10,
            title: `${issue.identifier} ${issue.title}`,
            updatedAt: issue.updatedAt,
            issue: {
              id: issue.id,
              identifier: issue.identifier,
              title: issue.title,
              status: issue.status,
              updatedAt: issue.updatedAt,
            },
          }));
        const artifacts = own.flatMap((issue) =>
          board.files
            .filter((file) => file.issueId === issue.id && isFound(file.originalFilename))
            .map((file) => ({
              id: `attachment:${file.id}`,
              type: 'artifact',
              score: 50,
              title: file.originalFilename,
              updatedAt: file.createdAt,
              artifact: {
                id: file.id,
                source: 'attachment',
                issueId: issue.id,
                issueIdentifier: issue.identifier,
                issueTitle: issue.title,
              },
            })),
        );
        const agents = board.agents
          .filter(({ name }) => isFound(name))
          .map(({ id, name }) => ({ id, type: 'agent', score: 200, title: name, updatedAt: null }));
        const results = [...agents, ...issues, ...artifacts].sort(
          (left, right) => right.score - left.score,
        );
        return ok({ results: results.slice(0, limit), hasMore: results.length > limit });
      },
    },
  ];
};
