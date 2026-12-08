import type { AccountId } from '@relay/shared';

interface QueuedSend {
  readonly accountId: AccountId;
  readonly cancel: () => void;
}

export class QueuedSends {
  private readonly queued = new Map<string, QueuedSend>();

  add(id: string, send: QueuedSend): void {
    this.queued.set(id, send);
  }

  delete(id: string): void {
    this.queued.delete(id);
  }

  cancelAccount(accountId: AccountId): void {
    [...this.queued]
      .filter(([, send]) => send.accountId === accountId)
      .forEach(([id, send]) => {
        this.queued.delete(id);
        send.cancel();
      });
  }
}
