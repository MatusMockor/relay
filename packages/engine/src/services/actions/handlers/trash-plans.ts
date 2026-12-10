import type { MailboxRole } from '@relay/shared/domain';
import type { MailCopies } from '../../shared/mail-copies';
import { uniqueIds } from './located-ids';
import { copiesIn, receivedIn, rolesAfter } from './physical-messages';
import {
  type LocatedMessage,
  moveTo,
  originsOf,
  plan,
  returnTo,
  settledState,
  type StateMovePlan,
  type StateMovePlanner,
} from './state-move-plan';

const RESTORE_TARGETS: readonly MailboxRole[] = ['inbox', 'archive', 'sent', 'spam', 'custom'];
const TRASH_SOURCES: readonly MailboxRole[] = ['inbox', 'archive', 'spam', 'custom'];

const trashSources = (
  messages: readonly LocatedMessage[],
  copies: MailCopies,
): LocatedMessage[] => {
  const received = receivedIn(copies, messages, TRASH_SOURCES);
  return received.length > 0 ? received : copiesIn(copies, messages, ['sent']);
};

export const trash: StateMovePlanner = (messages, thread, copies) => {
  if (thread.state === 'trash') {
    return plan('trash');
  }
  const sources = trashSources(messages, copies);
  return {
    ...moveTo('trash', sources, 'trash'),
    origins: [{ kind: 'trash-origin', remember: originsOf(sources), forget: [] }],
  };
};

const restoreCopies = (
  trashed: readonly LocatedMessage[],
  messages: readonly LocatedMessage[],
  copies: MailCopies,
): StateMovePlan => {
  const moves = trashed.map(({ message, placement, origin }) => ({
    messageId: message.id,
    source: placement,
    ...returnTo(origin, RESTORE_TARGETS),
  }));
  return {
    ...plan(settledState(rolesAfter(copies, messages, moves)), moves),
    origins: [{ kind: 'trash-origin', remember: [], forget: uniqueIds(moves) }],
  };
};

const lastTrashed = (trashed: readonly LocatedMessage[]): LocatedMessage[] => {
  const times = trashed.flatMap(({ trashedAt }) => (trashedAt === undefined ? [] : [trashedAt]));
  if (times.length === 0) {
    return [...trashed];
  }
  const latest = times.reduce((last, time) => (time > last ? time : last));
  return trashed.filter(({ trashedAt }) => trashedAt === latest);
};

export const restore: StateMovePlanner = (messages, _thread, copies) =>
  restoreCopies(copiesIn(copies, messages, ['trash']), messages, copies);

export const undoTrash: StateMovePlanner = (messages, _thread, copies) =>
  restoreCopies(lastTrashed(copiesIn(copies, messages, ['trash'])), messages, copies);
