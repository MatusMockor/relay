import type { MailAccount } from '@relay/shared/domain';
import { ConnectionInterruptedError, ProviderError } from '../../errors';
import type { CredentialVault } from '../../ports/credential-vault';
import type { MailProvider } from '../../ports/mail-provider';
import type { MailProviderFactory } from '../../ports/mail-provider-factory';

type ProviderWork<Result> = (provider: MailProvider) => Promise<Result>;

export class MailProviderSessions {
  private readonly live = new Set<MailProvider>();
  private readonly interrupted = new WeakSet<MailProvider>();

  constructor(
    private readonly factory: MailProviderFactory,
    private readonly vault: CredentialVault,
  ) {}

  async open(account: MailAccount): Promise<MailProvider> {
    const provider = await this.create(account);
    await this.connect(account, provider);
    return provider;
  }

  async with<Result>(account: MailAccount, work: ProviderWork<Result>): Promise<Result> {
    const provider = await this.open(account);
    try {
      return await work(provider);
    } finally {
      await provider.close().catch(() => undefined);
    }
  }

  async openInterruptible(account: MailAccount): Promise<MailProvider> {
    const provider = await this.create(account);
    this.live.add(provider);
    try {
      await this.connect(account, provider);
      return provider;
    } catch (error) {
      this.live.delete(provider);
      throw error;
    }
  }

  async closeInterruptible(provider: MailProvider): Promise<void> {
    await provider.close().catch(() => undefined);
    this.live.delete(provider);
  }

  async interruptible<Result>(account: MailAccount, work: ProviderWork<Result>): Promise<Result> {
    const provider = await this.create(account);
    this.live.add(provider);
    try {
      await this.connect(account, provider);
      return await work(provider);
    } catch (error) {
      if (this.interrupted.has(provider)) {
        throw new ConnectionInterruptedError(`Connection to ${account.email} was interrupted`, {
          cause: error,
        });
      }
      throw error;
    } finally {
      await this.closeInterruptible(provider);
    }
  }

  interruptAll(): number {
    const providers = [...this.live];
    this.live.clear();
    providers.forEach((provider) => {
      this.interrupted.add(provider);
      provider.abort();
    });
    return providers.length;
  }

  private async create(account: MailAccount): Promise<MailProvider> {
    const credentials = await this.vault.get(account.id);
    if (credentials === null) {
      throw new ProviderError(`No credentials stored for account ${account.email}`);
    }
    try {
      return this.factory.create(account, credentials);
    } catch (error) {
      throw connectFailure(account, error);
    }
  }

  private async connect(account: MailAccount, provider: MailProvider): Promise<void> {
    try {
      await provider.connect();
    } catch (error) {
      throw connectFailure(account, error);
    }
  }
}

const connectFailure = (account: MailAccount, error: unknown): ProviderError =>
  new ProviderError(`Could not connect to ${account.email}: ${errorMessage(error)}`, {
    cause: error,
  });

export const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);
