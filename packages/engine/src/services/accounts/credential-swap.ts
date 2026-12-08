import {
  GOOGLE_ACCOUNT_MISMATCH,
  type MailAccount,
  type OAuthCredentials,
} from '@relay/shared/domain';
import { ProviderError, ValidationError } from '../../errors';
import type { ConditionalCredentialVault } from '../../ports/credential-vault';
import { ensureReplacementActive } from './ensure-replacement-active';

const WRITE_ATTEMPTS = 2;

export class CredentialSwap {
  constructor(private readonly vault: ConditionalCredentialVault) {}

  async write(
    account: MailAccount,
    candidate: OAuthCredentials,
    signal?: AbortSignal,
    attempt = 1,
  ): Promise<OAuthCredentials | null> {
    const stored = await this.stored(account);
    ensureReplacementActive(account, signal);
    if (stored?.subject !== undefined && stored.subject !== candidate.subject) {
      throw new ValidationError(GOOGLE_ACCOUNT_MISMATCH);
    }
    if (await this.store(account, stored, candidate)) {
      return stored;
    }
    if (attempt >= WRITE_ATTEMPTS) {
      throw new ProviderError(
        `Could not connect to ${account.email}: the stored credentials changed, try again`,
      );
    }
    return this.write(account, candidate, signal, attempt + 1);
  }

  async restore(
    account: MailAccount,
    candidate: OAuthCredentials,
    stored: OAuthCredentials | null,
  ): Promise<void> {
    if (stored === null) {
      await this.vault.delete(account.id);
      return;
    }
    await this.vault.setIfUnchanged(account.id, candidate, stored);
  }

  discard(account: MailAccount): Promise<void> {
    return this.vault.delete(account.id);
  }

  private async store(
    account: MailAccount,
    stored: OAuthCredentials | null,
    candidate: OAuthCredentials,
  ): Promise<boolean> {
    if (stored !== null) {
      return this.vault.setIfUnchanged(account.id, stored, candidate);
    }
    await this.vault.set(account.id, candidate);
    return true;
  }

  private async stored(account: MailAccount): Promise<OAuthCredentials | null> {
    const stored = await this.vault.get(account.id);
    if (stored?.kind === 'password') {
      throw new ValidationError(`${account.email} does not sign in with OAuth`);
    }
    return stored;
  }
}
