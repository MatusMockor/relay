import type { SentLookup, SentLookupInput, UserId } from '@relay/shared/domain';
import type { AccountRepository } from '../../ports/account-repository';
import type { Logger } from '../../ports/logger';
import type { MailProvider } from '../../ports/mail-provider';
import type { MailboxRepository } from '../../ports/mailbox-repository';
import { errorMessage, type MailProviderSessions } from '../shared/mail-provider-sessions';

export interface SentMessageLookupDeps {
  readonly accounts: AccountRepository;
  readonly mailboxes: MailboxRepository;
  readonly sessions: MailProviderSessions;
  readonly logger: Logger;
}

const UNKNOWN: SentLookup = { status: 'unknown' };

const searchSent = async (
  provider: MailProvider,
  path: string,
  messageIdHeader: string,
): Promise<SentLookup> => {
  const { uidValidity } = await provider.status(path);
  const hits = await provider.searchRelated(path, uidValidity, [messageIdHeader], {
    match: 'message-id',
  });
  if (hits.length === 0) {
    return { status: 'not_found' };
  }
  const headers = await provider.fetchThreadHeaders(path, uidValidity, hits);
  const own = headers.some(({ messageId }) => messageId === messageIdHeader);
  return { status: own ? 'sent' : 'not_found' };
};

export class SentMessageLookup {
  constructor(private readonly deps: SentMessageLookupDeps) {}

  async find(userId: UserId, input: SentLookupInput): Promise<SentLookup> {
    try {
      return await this.lookUp(userId, input);
    } catch (error) {
      this.deps.logger.warn('Looking up a sent mail failed', {
        accountId: input.accountId,
        error: errorMessage(error),
      });
      return UNKNOWN;
    }
  }

  private async lookUp(userId: UserId, input: SentLookupInput): Promise<SentLookup> {
    const account = await this.deps.accounts.findById(userId, input.accountId);
    if (account === null) {
      return UNKNOWN;
    }
    const mailbox = await this.deps.mailboxes.findByRole(account.id, 'sent');
    if (mailbox === null) {
      return UNKNOWN;
    }
    return this.deps.sessions.with(account, (provider) =>
      searchSent(provider, mailbox.path, input.messageIdHeader),
    );
  }
}
