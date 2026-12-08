import type { UpdateAccountBody } from '@relay/shared/api';
import {
  GOOGLE_IDENTITY_UNVERIFIED,
  type MailAccount,
  type OAuthCredentials,
  type UserId,
} from '@relay/shared/domain';
import { NotFoundError, ProviderError, ValidationError } from '../../errors';
import type { AccountRepository } from '../../ports/account-repository';
import type { IdGenerator } from '../../ports/id-generator';
import type { ExclusiveAccountRuns } from '../sync/account-run-queue';
import { type ConnectionTester, describeFailure } from './connection-tester';
import type { CredentialSwap } from './credential-swap';
import { probeAccount } from './probe-account';

export interface CredentialReplacement {
  readonly credentials: OAuthCredentials;
  readonly signal?: AbortSignal;
}

export interface CredentialReplacerDeps {
  readonly accounts: AccountRepository;
  readonly swap: CredentialSwap;
  readonly tester: ConnectionTester;
  readonly runs: ExclusiveAccountRuns;
  readonly ids: IdGenerator;
}

export class CredentialReplacer {
  constructor(private readonly deps: CredentialReplacerDeps) {}

  async replace(
    userId: UserId,
    account: MailAccount,
    body: UpdateAccountBody,
    replacement: CredentialReplacement,
  ): Promise<MailAccount> {
    const { credentials, signal } = replacement;
    if (Object.keys(body).length > 0) {
      throw new ValidationError('A credential replacement takes no other account changes');
    }
    if (account.provider !== credentials.provider) {
      throw new ValidationError(`${account.email} cannot use ${credentials.provider} credentials`);
    }
    if (credentials.subject === undefined) {
      throw new ValidationError(GOOGLE_IDENTITY_UNVERIFIED);
    }
    this.ensureActive(account, signal);
    await this.verify(account, credentials, signal);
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
    const stored = await this.deps.swap.write(account, candidate);
    const updated = await this.deps.accounts
      .update(userId, account.id, {})
      .catch(async (error: unknown) => {
        await this.deps.swap.restore(account, candidate, stored).catch(() => undefined);
        return Promise.reject(error instanceof Error ? error : new Error(String(error)));
      });
    if (updated === null) {
      await this.deps.swap.discard(account);
      throw new NotFoundError('Account', account.id);
    }
    return updated;
  }

  private async verify(
    account: MailAccount,
    credentials: OAuthCredentials,
    signal: AbortSignal | undefined,
  ): Promise<void> {
    const probe = probeAccount(account, this.deps.ids.generate('account'));
    const failure = describeFailure(await this.deps.tester.test(probe, credentials, signal));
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
