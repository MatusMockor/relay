import type { MailAccount } from '@relay/shared/domain';
import { ConnectionInterruptedError, ProviderError } from '../../errors';
import type { CredentialVault } from '../../ports/credential-vault';
import type { MailProvider } from '../../ports/mail-provider';
import type { MailProviderFactory } from '../../ports/mail-provider-factory';

export class MailProviderSessions {
  private readonly live = new Set<MailProvider>();
  private readonly interrupted = new WeakSet<MailProvider>();

  constructor(
    private readonly factory: MailProviderFactory,
    private readonly vault: CredentialVault,
  ) {}

  async open(account: MailAccount): Promise<MailProvider> {
    const credentials = await this.vault.get(account.id);
    if (credentials === null) {
      throw new ProviderError(`No credentials stored for account ${account.email}`);
    }
    try {
      const provider = this.factory.create(account, credentials);
      await provider.connect();
      return provider;
    } catch (error) {
      throw new ProviderError(`Could not connect to ${account.email}: ${errorMessage(error)}`, {
        cause: error,
      });
    }
  }

  async with<Result>(
    account: MailAccount,
    work: (provider: MailProvider) => Promise<Result>,
  ): Promise<Result> {
    const provider = await this.open(account);
    this.live.add(provider);
    try {
      return await work(provider);
    } catch (error) {
      if (this.interrupted.has(provider)) {
        throw new ConnectionInterruptedError(`Connection to ${account.email} was interrupted`, {
          cause: error,
        });
      }
      throw error;
    } finally {
      this.live.delete(provider);
      await provider.close().catch(() => undefined);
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
}

export const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);
