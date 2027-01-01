import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { created, type DeskReply, type DeskRoute, ok, refused, route } from './desk-reply';
import type { DeskState } from './desk-state';
import { uploadedFile } from './uploaded-file';
import { type DeskIssue, deskIssue, ownerComment } from './paperclip-issue';

const CommentSchema = z.object({
  body: z.string().min(1),
  clientRequestId: z.uuid().optional(),
  attachmentIds: z.array(z.uuid()).default([]),
});

const ChangeSchema = z.object({
  status: z.string().optional(),
  assigneeAgentId: z.string().nullish(),
  assigneeUserId: z.string().nullish(),
  comment: z.string().optional(),
  commentClientRequestId: z.uuid().optional(),
  attachmentIds: z.array(z.uuid()).default([]),
});

const NewIssueSchema = z.object({
  title: z.string().optional(),
  description: z.string().default(''),
  status: z.string().default('todo'),
  assigneeAgentId: z.string().nullable().default(null),
  idempotencyKey: z.string().nullable().default(null),
});

const INVALID = refused(400, 'Validation error');
const CLOSED: readonly string[] = ['done', 'cancelled'];
const RESOLUTIONS: Readonly<Record<string, string>> = {
  accept: 'accepted',
  reject: 'rejected',
  respond: 'answered',
};

const jsonOf = (raw: string): unknown => JSON.parse(raw === '' ? '{}' : raw) as unknown;

const touch = (issue: DeskIssue): void => {
  issue.updatedAt = new Date().toISOString();
};

const say = (
  issue: DeskIssue,
  { body, clientRequestId, attachmentIds }: z.infer<typeof CommentSchema>,
): DeskReply => {
  const known = issue.comments.find(
    (comment) => clientRequestId !== undefined && comment.clientRequestId === clientRequestId,
  );
  if (known !== undefined && known.body !== body) {
    return refused(409, 'Message request ID was already used for different content');
  }
  if (known !== undefined) {
    return created(known);
  }
  const comment = ownerComment(body, clientRequestId ?? null);
  issue.comments.push(comment);
  issue.files
    .filter(({ id }) => attachmentIds.includes(id))
    .forEach((file) => {
      file.issueCommentId = comment.id;
    });
  touch(issue);
  return created(comment);
};

const reopen = (issue: DeskIssue): void => {
  if (CLOSED.includes(issue.status) && issue.assigneeAgentId !== null) {
    issue.status = 'todo';
  }
};

const change = (issue: DeskIssue, raw: string): DeskReply => {
  const { data } = ChangeSchema.safeParse(jsonOf(raw));
  if (data === undefined) {
    return INVALID;
  }
  const spoken =
    data.comment === undefined
      ? null
      : say(issue, {
          body: data.comment,
          clientRequestId: data.commentClientRequestId,
          attachmentIds: data.attachmentIds,
        });
  if (spoken !== null && spoken.status >= 400) {
    return spoken;
  }
  const { assigneeAgentId = issue.assigneeAgentId, assigneeUserId = issue.assigneeUserId } = data;
  Object.assign(issue, { assigneeAgentId, assigneeUserId, status: data.status ?? issue.status });
  touch(issue);
  return ok(issue);
};

const settle = (issue: DeskIssue, interactionId: string, action: string): DeskReply => {
  const interaction = issue.interactions.find(({ id }) => id === interactionId);
  if (interaction === undefined) {
    return refused(404, 'Interaction not found');
  }
  if (interaction.status !== 'pending') {
    return refused(409, 'Interaction is already resolved', 'interaction_already_resolved');
  }
  interaction.status = RESOLUTIONS[action] ?? 'answered';
  touch(issue);
  return ok(interaction);
};

const create = (state: DeskState, companyId: string, raw: string): DeskReply => {
  const { data } = NewIssueSchema.safeParse(jsonOf(raw));
  const company = state.company(companyId);
  if (data === undefined || company === undefined) {
    return INVALID;
  }
  const known = state.issues.find(
    ({ idempotencyKey }) => idempotencyKey !== null && idempotencyKey === data.idempotencyKey,
  );
  if (known !== undefined) {
    return ok({ ...known, deduplicated: true, deduplicationReason: 'idempotency_key' });
  }
  const now = new Date().toISOString();
  const issue = deskIssue({
    companyId,
    identifier: `${company.issuePrefix}-${String(state.issues.length + 1)}`,
    title: data.title ?? data.description.split('\n')[0] ?? '',
    description: data.description,
    status: data.status,
    assigneeAgentId: data.assigneeAgentId,
    idempotencyKey: data.idempotencyKey,
    createdAt: now,
  });
  state.issues.push(issue);
  return created(issue);
};

export const paperclipWrites = (state: DeskState): DeskRoute[] => {
  const write = (
    method: string,
    path: string,
    answer: (issue: DeskIssue, raw: string, parts: readonly string[]) => DeskReply,
  ) =>
    route(method, path, ({ raw }, [reference = '', ...parts]) => {
      const issue = state.issue(reference);
      return issue === undefined ? refused(404, 'Issue not found') : answer(issue, raw, parts);
    });
  return [
    write('PATCH', 'issues/:id', change),
    write('POST', 'issues/:id/comments', (issue, raw) => {
      const { data } = CommentSchema.safeParse(jsonOf(raw));
      const reply = data === undefined ? INVALID : say(issue, data);
      reopen(issue);
      return reply;
    }),
    write('POST', 'issues/:id/interactions/:id/:id', (issue, _raw, [id = '', action = '']) =>
      settle(issue, id, action),
    ),
    route('POST', 'companies/:id/issues', ({ raw }, [companyId = '']) =>
      create(state, companyId, raw),
    ),
    route('POST', 'companies/:id/issues/:id/attachments', (request, [, reference = '']) => {
      const file = uploadedFile(request, randomUUID());
      if (file === null) {
        return INVALID;
      }
      state.issue(reference)?.files.push(file);
      const { content: _content, ...stored } = file;
      return created(stored);
    }),
    route('POST', 'agents/:id/resume', (_request, [agentId = '']) => {
      const agent = state.agent(agentId);
      if (agent === undefined) {
        return refused(404, 'Agent not found');
      }
      agent.status = 'idle';
      return ok(agent);
    }),
  ];
};
