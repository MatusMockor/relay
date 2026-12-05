import { isOwnMessage } from '@relay/client/mobile';
import type { ThreadDetail, ThreadState } from '@relay/shared';

export type ThreadActionId = 'done' | 'remind' | 'return' | 'reply';

const ACTIONS: Readonly<Record<ThreadState, readonly ThreadActionId[]>> = {
  inbox: ['done', 'remind', 'reply'],
  reminder: ['return', 'reply'],
  done: ['return', 'reply'],
  trash: [],
  spam: [],
};

const OWN_ONLY: readonly ThreadActionId[] = ['reply'];

export const threadActions = (
  { thread, messages }: ThreadDetail,
  ownEmails: ReadonlySet<string>,
): readonly ThreadActionId[] => {
  const ownOnly =
    messages.length > 0 && messages.every((message) => isOwnMessage(message, ownEmails));
  return ownOnly ? OWN_ONLY : ACTIONS[thread.state];
};
