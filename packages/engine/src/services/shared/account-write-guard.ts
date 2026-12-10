import type { AccountId } from '@relay/shared/domain';
import { KeyedSerializer } from './keyed-serializer';

export interface AccountWriteSerializer {
  run<Result>(accountId: AccountId, work: () => Promise<Result>): Promise<Result>;
}

export class AccountWriteGuard implements AccountWriteSerializer {
  private readonly serializer = new KeyedSerializer();

  run<Result>(accountId: AccountId, work: () => Promise<Result>): Promise<Result> {
    return this.serializer.run(accountId, work);
  }
}
