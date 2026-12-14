import type { MailAccount } from '@relay/shared/domain';
import { ConnectionInterruptedError, ProviderError } from '../../errors';
import type { CredentialVault } from '../../ports/credential-vault';
import type { MailProvider } from '../../ports/mail-provider';
import type { MailProviderFactory } from '../../ports/mail-provider-factory';

type ProviderWork<Result> = (provider: MailProvider) => Promise<Result>;

export class MailProviderSessions {
  private readonly live = new Set<MailProvider>();
  private readonly interrupted = new WeakSet<MailProvider>();
  private interruptions = 0;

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

  generation(): number {
    return this.interruptions;
  }

  current(generation: number): boolean {
    return generation === this.interruptions;
  }

  async openInterruptible(account: MailAccount, generation: number): Promise<MailProvider> {
    this.refuseStale(account, generation);
    const provider = await this.create(account).catch((error: unknown) => {
      this.refuseStale(account, generation, error);
      throw error;
    });
    this.live.add(provider);
    if (!this.current(generation)) {
      this.interrupt(provider);
    }
    try {
      await provider.connect();
      return provider;
    } catch (error) {
      this.live.delete(provider);
      throw this.explain(account, provider, connectFailure(account, error));
    }
  }

  async closeInterruptible(provider: MailProvider): Promise<void> {
    await provider.close().catch(() => undefined);
    this.live.delete(provider);
  }

  async interruptible<Result>(
    account: MailAccount,
    generation: number,
    work: ProviderWork<Result>,
  ): Promise<Result> {
    const provider = await this.openInterruptible(account, generation);
    try {
      return await work(provider);
    } catch (error) {
      throw this.explain(account, provider, error);
    } finally {
      await this.closeInterruptible(provider);
    }
  }

  interruptAll(): number {
    this.interruptions += 1;
    const providers = [...this.live];
    providers.forEach((provider) => {
      this.interrupt(provider);
    });
    return providers.length;
  }

  private interrupt(provider: MailProvider): void {
    this.live.delete(provider);
    this.interrupted.add(provider);
    provider.abort();
  }

  private refuseStale(account: MailAccount, generation: number, cause?: unknown): void {
    if (this.current(generation)) {
      return;
    }
    throw interruptedError(account, cause);
  }

  private explain(account: MailAccount, provider: MailProvider, error: unknown): unknown {
    if (!this.interrupted.has(provider)) {
      return error;
    }
    return interruptedError(account, error);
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

const interruptedError = (account: MailAccount, cause: unknown): ConnectionInterruptedError =>
  new ConnectionInterruptedError(`Connection to ${account.email} was interrupted`, { cause });

const connectFailure = (account: MailAccount, error: unknown): ProviderError =>
  new ProviderError(`Could not connect to ${account.email}: ${errorMessage(error)}`, {
    cause: error,
  });

export const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);
