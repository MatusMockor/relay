import { ForbiddenError } from '@relay/engine';
import type { RecoveryCopy, RecoveryCopyId } from '@relay/shared/domain';
import type { RecoveryCopyRepository } from './recovery-copy-repository';

export type IsWindowOpen = (ownerId: string) => boolean;

export class WindowRecoveryCopies {
  private readonly owners = new Map<RecoveryCopyId, string>();

  constructor(
    private readonly copies: RecoveryCopyRepository,
    private readonly isWindowOpen: IsWindowOpen,
  ) {}

  async list(ownerId: string): Promise<RecoveryCopy[]> {
    const copies = await this.copies.list();
    return copies.filter(({ id }) => !this.belongsToAnother(id, ownerId));
  }

  async put(copy: RecoveryCopy, ownerId: string): Promise<void> {
    this.assertOwn(copy.id, ownerId);
    this.owners.set(copy.id, ownerId);
    await this.copies.put(copy);
  }

  async remove(id: RecoveryCopyId, ownerId: string): Promise<void> {
    this.assertOwn(id, ownerId);
    await this.copies.remove(id);
    this.owners.delete(id);
  }

  private assertOwn(id: RecoveryCopyId, ownerId: string): void {
    if (this.belongsToAnother(id, ownerId)) {
      throw new ForbiddenError('The recovery copy belongs to another window');
    }
  }

  private belongsToAnother(id: RecoveryCopyId, ownerId: string): boolean {
    const owner = this.owners.get(id);
    return owner !== undefined && owner !== ownerId && this.isWindowOpen(owner);
  }
}
