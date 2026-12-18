import type { AccountId } from '@relay/shared/domain';
import type { RemoteAttachmentParts } from '../../model/remote-mail';
import type { RemoteCopyLocation } from '../shared/verified-message-read';

const keyOf = (accountId: AccountId, location: RemoteCopyLocation): string =>
  `${accountId}:${location.path}:${String(location.uidValidity)}:${String(location.uid)}`;

export class RemotePartsCache {
  private readonly entries = new Map<string, RemoteAttachmentParts>();

  constructor(private readonly maxEntries: number) {}

  get(accountId: AccountId, location: RemoteCopyLocation): RemoteAttachmentParts | null {
    const key = keyOf(accountId, location);
    const cached = this.entries.get(key);
    if (cached === undefined) {
      return null;
    }
    this.entries.delete(key);
    this.entries.set(key, cached);
    return cached;
  }

  set(accountId: AccountId, location: RemoteCopyLocation, parts: RemoteAttachmentParts): void {
    if (this.maxEntries <= 0) {
      return;
    }
    const key = keyOf(accountId, location);
    this.entries.delete(key);
    this.entries.set(key, parts);
    for (const oldest of this.entries.keys()) {
      if (this.entries.size <= this.maxEntries) {
        return;
      }
      this.entries.delete(oldest);
    }
  }

  delete(accountId: AccountId, location: RemoteCopyLocation): void {
    this.entries.delete(keyOf(accountId, location));
  }
}
