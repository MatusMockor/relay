import { ForbiddenError } from '@relay/engine';
import type { RecoveryClaim, RecoveryCopy, RecoveryCopyId } from '@relay/shared/domain';
import type { RecoveryCopyRepository } from './recovery-copy-repository';

export class WindowRecoveryCopies {
  private readonly owners = new Map<RecoveryCopyId, string>();
  private readonly claims = new Map<RecoveryCopyId, string>();

  constructor(private readonly copies: RecoveryCopyRepository) {}

  async list(ownerId: string): Promise<RecoveryCopy[]> {
    const copies = await this.copies.list();
    return copies.filter(({ id }) => (this.owners.get(id) ?? ownerId) === ownerId);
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
    this.claims.delete(id);
  }

  async claim(id: RecoveryCopyId, ownerId: string): Promise<RecoveryClaim> {
    if (this.claims.has(id) || !this.isFreeFor(id, ownerId)) {
      return 'busy';
    }
    this.claims.set(id, ownerId);
    try {
      const copies = await this.copies.list();
      if (copies.some((copy) => copy.id === id)) {
        return 'claimed';
      }
    } catch (error) {
      this.claims.delete(id);
      throw error;
    }
    this.claims.delete(id);
    return 'gone';
  }

  release(id: RecoveryCopyId, ownerId: string): void {
    if (this.claims.get(id) === ownerId) {
      this.claims.delete(id);
    }
  }

  releaseOwner(ownerId: string): void {
    [this.owners, this.claims].forEach((held) => {
      held.forEach((owner, id) => {
        if (owner === ownerId) {
          held.delete(id);
        }
      });
    });
  }

  private assertOwn(id: RecoveryCopyId, ownerId: string): void {
    if (!this.isFreeFor(id, ownerId)) {
      throw new ForbiddenError('The recovery copy belongs to another window');
    }
  }

  private isFreeFor(id: RecoveryCopyId, ownerId: string): boolean {
    return [this.owners, this.claims].every((held) => (held.get(id) ?? ownerId) === ownerId);
  }
}
