import { isOwnMessage } from './own-emails';
import type { ThreadDetail, ThreadState } from '@relay/shared';

export type ThreadActionId = 'done' | 'remind' | 'return' | 'trash' | 'deleteForever' | 'reply';
export type ThreadActionOrigin = 'mail' | 'tasks' | 'search';

const ACTIONS: Readonly<Record<ThreadState, readonly ThreadActionId[]>> = {
  inbox: ['done', 'remind', 'trash', 'reply'],
  reminder: ['return', 'reply'],
  done: ['return', 'trash', 'reply'],
  trash: ['deleteForever'],
  spam: ['deleteForever'],
};

const OWN_ONLY: readonly ThreadActionId[] = ['reply'];
const HELD = new Set<ThreadState>(['trash', 'spam']);

const mailActions = (
  { thread, messages }: ThreadDetail,
  ownEmails: ReadonlySet<string>,
): readonly ThreadActionId[] => {
  if (HELD.has(thread.state)) {
    return ACTIONS[thread.state];
  }
  const ownOnly =
    messages.length > 0 && messages.every((message) => isOwnMessage(message, ownEmails));
  return ownOnly ? OWN_ONLY : ACTIONS[thread.state];
};

export const threadActions = (
  detail: ThreadDetail,
  ownEmails: ReadonlySet<string>,
  origin: ThreadActionOrigin = 'mail',
): readonly ThreadActionId[] => {
  const actions = mailActions(detail, ownEmails);
  if (origin !== 'tasks') {
    return actions;
  }
  return ['done', ...actions.filter((action) => action !== 'done')];
};
