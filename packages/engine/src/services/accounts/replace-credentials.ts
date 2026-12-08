import {
  GOOGLE_ACCOUNT_MISMATCH,
  GOOGLE_IDENTITY_UNVERIFIED,
  type MailAccount,
  type OAuthCredentials,
  type UserId,
} from '@relay/shared/domain';
import { NotFoundError, ProviderError, ValidationError } from '../../errors';
import type { AccountRepository } from '../../ports/account-repository';
import type { ConditionalCredentialVault } from '../../ports/credential-vault';
import type { ExclusiveAccountRuns } from '../sync/account-run-queue';
import { type ConnectionTester, describeFailure } from './connection-tester';
import { probeAccount } from './probe-account';

export interface CredentialReplacement {
  readonly credentials: OAuthCredentials;
  readonly signal?: AbortSignal;
}

export interface CredentialReplacerDeps {
  readonly accounts: AccountRepository;
  readonly vault: ConditionalCredentialVault;
  readonly tester: ConnectionTester;
  readonly runs: ExclusiveAccountRuns;
}

const WRITE_ATTEMPTS = 2;

export class CredentialReplacer {
  constructor(private readonly deps: CredentialReplacerDeps) {}

  async replace(
    userId: UserId,
    account: MailAccount,
    replacement: CredentialReplacement,
  ): Promise<MailAccount> {
    const { credentials, signal } = replacement;
    if (account.provider !== credentials.provider) {
      throw new ValidationError(`${account.email} cannot use ${credentials.provider} credentials`);
    }
    if (credentials.subject === undefined) {
      throw new ValidationError(GOOGLE_IDENTITY_UNVERIFIED);
    }
    this.ensureActive(account, signal);
    await this.verify(probeAccount(account), credentials, signal);
    this.ensureActive(account, signal);
    return this.deps.runs.exclusive(account.id, () =>
      this.commit(userId, account, credentials, signal),
    );
  }

  private async commit(
    userId: UserId,
    account: MailAccount,
    candidate: OAuthCredentials,
    signal: AbortSignal | undefined,
  ): Promise<MailAccount> {
    if ((await this.deps.accounts.findById(userId, account.id)) === null) {
      throw new NotFoundError('Account', account.id);
    }
    this.ensureActive(account, signal);
    const stored = await this.write(account, candidate);
    const updated = await this.deps.accounts
      .update(userId, account.id, {})
      .catch(async (error: unknown) => {
        await this.deps.vault.setIfUnchanged(account.id, candidate, stored);
        return Promise.reject(error instanceof Error ? error : new Error(String(error)));
      });
    if (updated === null) {
      await this.deps.vault.delete(account.id);
      throw new NotFoundError('Account', account.id);
    }
    return updated;
  }

  private async write(
    account: MailAccount,
    candidate: OAuthCredentials,
    attempt = 1,
  ): Promise<OAuthCredentials> {
    const stored = await this.stored(account);
    if (stored.subject !== undefined && stored.subject !== candidate.subject) {
      throw new ValidationError(GOOGLE_ACCOUNT_MISMATCH);
    }
    if (await this.deps.vault.setIfUnchanged(account.id, stored, candidate)) {
      return stored;
    }
    if (attempt >= WRITE_ATTEMPTS) {
      throw new ProviderError(
        `Could not connect to ${account.email}: the stored credentials changed, try again`,
      );
    }
    return this.write(account, candidate, attempt + 1);
  }

  private async stored(account: MailAccount): Promise<OAuthCredentials> {
    const stored = await this.deps.vault.get(account.id);
    if (stored === null) {
      throw new ProviderError(`No credentials stored for account ${account.email}`);
    }
    if (stored.kind !== 'oauth') {
      throw new ValidationError(`${account.email} does not sign in with OAuth`);
    }
    return stored;
  }

  private async verify(
    account: MailAccount,
    credentials: OAuthCredentials,
    signal: AbortSignal | undefined,
  ): Promise<void> {
    const failure = describeFailure(await this.deps.tester.test(account, credentials, signal));
    if (failure !== null) {
      throw new ProviderError(`Could not connect to ${account.email}: ${failure}`);
    }
  }

  private ensureActive(account: MailAccount, signal: AbortSignal | undefined): void {
    if (signal?.aborted === true) {
      throw new ProviderError(`Replacing the credentials of ${account.email} was cancelled`);
    }
  }
}
