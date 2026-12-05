import type { MailAccount, Message } from '@relay/shared/domain';
import type { RemoteBodyText } from '../../model/remote-mail';
import type { Logger } from '../../ports/logger';
import type { MessageParser } from '../../ports/message-parser';
import type { SyncStateRepository } from '../../ports/sync-state-repository';
import type { LingeringSessions } from '../shared/lingering-sessions';
import { errorMessage } from '../shared/mail-provider-sessions';
import type { LocatedPlacement, PlacementLocations } from '../shared/placement-locations';
import type { RemoteBody } from './remote-body-cache';
import type { RemoteBodyRead } from './remote-body-reads';
import {
  copyLocationOf,
  type RemoteCopyLocation,
  sameMessageId,
} from '../shared/verified-message-read';

export type RemoteBodyOutcome =
  | { readonly kind: 'body'; readonly body: RemoteBody; readonly cacheable: boolean }
  | { readonly kind: 'missing' }
  | { readonly kind: 'offline' }
  | { readonly kind: 'too_large' };

export interface RemoteBodyFetcherDeps {
  readonly sessions: LingeringSessions;
  readonly locations: PlacementLocations;
  readonly syncStates: SyncStateRepository;
  readonly parser: MessageParser;
  readonly read: RemoteBodyRead;
  readonly logger: Logger;
}

const MISSING: RemoteBodyOutcome = { kind: 'missing' };
const OFFLINE: RemoteBodyOutcome = { kind: 'offline' };
const TOO_LARGE: RemoteBodyOutcome = { kind: 'too_large' };
const UNREACHABLE: unique symbol = Symbol('unreachable');

export class RemoteBodyFetcher {
  constructor(private readonly deps: RemoteBodyFetcherDeps) {}

  async fetch(account: MailAccount, message: Message): Promise<RemoteBodyOutcome> {
    for (const located of await this.deps.locations.of(message)) {
      const outcome = await this.fetchAt(account, message, located);
      if (outcome !== MISSING) {
        return outcome;
      }
    }
    return MISSING;
  }

  private async fetchAt(
    account: MailAccount,
    message: Message,
    located: LocatedPlacement,
  ): Promise<RemoteBodyOutcome> {
    const location = await copyLocationOf(this.deps.syncStates, located);
    if (location === null) {
      return MISSING;
    }
    const response = await this.read(account, location);
    if (response === UNREACHABLE) {
      return OFFLINE;
    }
    return response === null ? MISSING : this.outcomeOf(response, message);
  }

  private async read(
    account: MailAccount,
    location: RemoteCopyLocation,
  ): Promise<RemoteBodyText | null | typeof UNREACHABLE> {
    try {
      return await this.deps.sessions.with(account, (provider) =>
        this.deps.read(provider, location),
      );
    } catch (error) {
      return this.failed(account, error);
    }
  }

  private outcomeOf(response: RemoteBodyText, message: Message): Promise<RemoteBodyOutcome> {
    if (response.kind === 'too_large') {
      return Promise.resolve(sameMessageId(message, response) ? TOO_LARGE : MISSING);
    }
    if (response.kind === 'incomplete') {
      return Promise.resolve(MISSING);
    }
    const cacheable = response.kind === 'source' || response.complete;
    return this.parse(response.source, message, cacheable);
  }

  private async parse(
    source: Uint8Array,
    message: Message,
    cacheable: boolean,
  ): Promise<RemoteBodyOutcome> {
    const parsed = await this.deps.parser.parse(source).catch(() => null);
    if (parsed === null || !sameMessageId(message, parsed)) {
      return MISSING;
    }
    return {
      kind: 'body',
      body: { textBody: parsed.textBody, htmlBody: parsed.htmlBody },
      cacheable,
    };
  }

  private failed(account: MailAccount, error: unknown): typeof UNREACHABLE {
    this.deps.logger.info('Remote message body is unavailable', {
      accountId: account.id,
      error: errorMessage(error),
    });
    return UNREACHABLE;
  }
}
