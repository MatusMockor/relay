import type { AccountCredentials, AccountId, MailAccount } from '@relay/shared/domain';
import type { MailProvider, MailProviderFactory } from '../../../src';
import { FakeMailProvider } from './fake-mail-provider';
import type { FakeMailServer } from './fake-mail-server';

export interface CreatedProvider {
  readonly accountId: AccountId;
  readonly credentials: AccountCredentials;
}

export class FakeMailProviderFactory implements MailProviderFactory {
  readonly servers = new Map<string, FakeMailServer>();
  readonly created: CreatedProvider[] = [];

  register(email: string, server: FakeMailServer): FakeMailServer {
    this.servers.set(email.toLowerCase(), server);
    return server;
  }

  create(account: MailAccount, credentials: AccountCredentials): MailProvider {
    this.created.push({ accountId: account.id, credentials });
    return new FakeMailProvider(this.servers.get(account.email.toLowerCase()) ?? null, credentials);
  }
}
