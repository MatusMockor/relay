import type { RecoveryCopy, RecoveryCopyId } from '@relay/shared';

export interface RecoveryCopies {
  list(): Promise<readonly RecoveryCopy[]>;
  put(copy: RecoveryCopy): Promise<void>;
  remove(id: RecoveryCopyId): Promise<void>;
}

export const NO_RECOVERY_COPIES: RecoveryCopies = {
  list: () => Promise.resolve([]),
  put: () => Promise.resolve(),
  remove: () => Promise.resolve(),
};
