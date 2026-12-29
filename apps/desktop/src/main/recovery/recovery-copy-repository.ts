import type { RecoveryCopy, RecoveryCopyId } from '@relay/shared/domain';

export interface RecoveryCopyRepository {
  list(): Promise<readonly RecoveryCopy[]>;
  put(copy: RecoveryCopy): Promise<void>;
  remove(id: RecoveryCopyId): Promise<void>;
}
