import type { AgentWorkOutput, AgentWorkOutputs } from '@relay/shared/domain';
import { toIso } from '../../core/timestamp';
import type { PaperclipTask } from './paperclip-task';
import type { PaperclipAttachment, PaperclipDocument } from './paperclip-work-schemas';
import { toFile } from './task-entries';

const MAX_OUTPUTS = 500;

const toDocument = ({ key, title, updatedAt }: PaperclipDocument): AgentWorkOutput => ({
  kind: 'document',
  key,
  title: title?.trim() ? title : key,
  at: toIso(updatedAt),
});

const entryOf = (
  { issue, comments }: PaperclipTask,
  { issueCommentId }: PaperclipAttachment,
): string | null => {
  if (!issueCommentId) {
    return issue.id;
  }
  const comment = comments.find(({ id }) => id === issueCommentId);
  return comment === undefined || comment.deletedAt ? null : comment.id;
};

const moment = ({ at }: AgentWorkOutput): number => (at === null ? 0 : Date.parse(at));

export const outputsOf = (task: PaperclipTask): AgentWorkOutputs => {
  const items = [
    ...task.documents.map(toDocument),
    ...task.attachments.map(
      (file): AgentWorkOutput => ({
        kind: 'file',
        file: toFile(file),
        entryId: entryOf(task, file),
        at: file.createdAt ? toIso(file.createdAt) : null,
      }),
    ),
  ].sort((left, right) => moment(right) - moment(left));
  return { items: items.slice(0, MAX_OUTPUTS), complete: items.length <= MAX_OUTPUTS };
};
