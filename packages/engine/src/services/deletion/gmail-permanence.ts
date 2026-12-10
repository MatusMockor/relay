import type { Mailbox, MailboxId, Message } from '@relay/shared/domain';
import type { MailProvider } from '../../ports/mail-provider';
import type { RemovedPlacements } from './deletion-commit';

export interface PermanenceVerdict {
  readonly confirmed: ReadonlySet<string>;
  readonly survivors: ReadonlySet<string>;
  readonly unknown: ReadonlySet<string>;
}

const SEARCHED_ROLES = ['archive', 'trash', 'spam'] as const;

const searchedPaths = (mailboxes: readonly Mailbox[]): string[] | null => {
  const roles = new Set(mailboxes.map((mailbox) => mailbox.role));
  if (!SEARCHED_ROLES.every((role) => roles.has(role))) {
    return null;
  }
  const searched = new Set<string>(SEARCHED_ROLES);
  return mailboxes.filter((mailbox) => searched.has(mailbox.role)).map(({ path }) => path);
};

const unverified = (ids: readonly string[], found: ReadonlySet<string>): PermanenceVerdict => ({
  confirmed: new Set(),
  survivors: found,
  unknown: new Set(ids.filter((id) => !found.has(id))),
});

export const verifyGmailPermanence = async (
  provider: MailProvider,
  mailboxes: readonly Mailbox[],
  emailIds: readonly string[],
): Promise<PermanenceVerdict> => {
  const ids = [...new Set(emailIds)];
  const paths = searchedPaths(mailboxes);
  const found = new Set<string>();
  if (ids.length === 0 || paths === null) {
    return unverified(ids, found);
  }
  for (const path of paths) {
    const hits = await provider.searchEmailIds(path, ids).catch(() => null);
    if (hits === null) {
      return unverified(ids, found);
    }
    hits.forEach((id) => found.add(id));
  }
  return {
    confirmed: new Set(ids.filter((id) => !found.has(id))),
    survivors: found,
    unknown: new Set(),
  };
};

export const confirmedPlacements = (
  aliases: readonly Message[],
  mailboxes: readonly Mailbox[],
  confirmed: ReadonlySet<string>,
): RemovedPlacements[] => {
  const roles = new Map(mailboxes.map((mailbox) => [mailbox.id, mailbox.role]));
  const groups = new Map<MailboxId, number[]>();
  for (const alias of aliases) {
    if (alias.emailId === null || !confirmed.has(alias.emailId)) {
      continue;
    }
    for (const placement of alias.placements) {
      groups.set(placement.mailboxId, [...(groups.get(placement.mailboxId) ?? []), placement.uid]);
    }
  }
  return [...groups].map(([mailboxId, uids]) => ({
    mailboxId,
    role: roles.get(mailboxId) ?? 'custom',
    uids: [...new Set(uids)],
  }));
};
