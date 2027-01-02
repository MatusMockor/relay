import { type DeskRoute, ok, route } from './desk-reply';
import type { DeskState } from './desk-state';
import type { DeskIssue } from './paperclip-issue';

const DEFAULT_LIMIT = 20;

const plain = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

const searchedTexts = ({ identifier, title, description, documents, comments }: DeskIssue) => [
  { field: 'identifier', text: identifier },
  { field: 'title', text: title },
  { field: 'description', text: description },
  ...documents.flatMap(({ title: name, body }) => [
    { field: 'document', text: name },
    { field: 'document', text: body },
  ]),
  ...comments.map(({ body }) => ({ field: 'comment', text: body })),
];

const fieldsWith = (issue: DeskIssue, query: string): string[] => [
  ...new Set(
    searchedTexts(issue)
      .filter(({ text }) => plain(text).includes(query))
      .map(({ field }) => field),
  ),
];

const found = (issue: DeskIssue, prefix: string, matchedFields: readonly string[]) => ({
  id: issue.id,
  type: 'issue',
  score: 1,
  title: issue.title,
  href: `/${prefix}/issues/${issue.identifier}`,
  matchedFields,
  sourceLabel: null,
  snippet: null,
  snippets: [],
  issue: {
    id: issue.id,
    identifier: issue.identifier,
    title: issue.title,
    status: issue.status,
    priority: issue.priority,
    assigneeAgentId: issue.assigneeAgentId,
    assigneeUserId: issue.assigneeUserId,
    projectId: null,
    updatedAt: issue.updatedAt,
  },
  updatedAt: issue.updatedAt,
  previewImageUrl: null,
});

export const paperclipSearch = (state: DeskState): DeskRoute =>
  route('GET', 'companies/:id/search', ({ params }, [companyId = '']) => {
    const query = params.get('q') ?? '';
    const limit = Number(params.get('limit') ?? DEFAULT_LIMIT);
    const offset = Number(params.get('offset') ?? 0);
    const prefix = state.company(companyId)?.issuePrefix ?? '';
    const results = state
      .issuesOf(companyId)
      .map((issue) => ({ issue, fields: fieldsWith(issue, plain(query)) }))
      .filter(({ fields }) => fields.length > 0)
      .map(({ issue, fields }) => found(issue, prefix, fields));
    return ok({
      query,
      normalizedQuery: plain(query),
      scope: params.get('scope') ?? 'all',
      sort: params.get('sort') ?? 'relevance',
      limit,
      offset,
      results: results.slice(offset, offset + limit),
      countsByType: { issue: results.length },
      zeroResults: null,
      hasMore: results.length > offset + limit,
    });
  });
