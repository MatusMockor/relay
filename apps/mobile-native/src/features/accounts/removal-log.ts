import type { AccountId } from '@relay/shared';
import { useAppServices } from '../../app/app-services';

export interface RemovalTicket {
  readonly removedSince: () => ReadonlySet<AccountId>;
  readonly settle: () => void;
}

interface Removal {
  readonly generation: number;
  readonly accountId: AccountId;
}

export class RemovalLog {
  private generation = 0;
  private ticketCount = 0;
  private removals: readonly Removal[] = [];
  private readonly open = new Map<number, number>();
  private removed: ReadonlySet<AccountId> = new Set();
  private readonly listeners = new Set<() => void>();

  remove(accountId: AccountId): void {
    this.generation += 1;
    this.removals = [...this.removals, { generation: this.generation, accountId }];
    this.removed = new Set([...this.removed, accountId]);
    this.prune();
    this.listeners.forEach((listener) => {
      listener();
    });
  }

  readonly removedInSession = (): ReadonlySet<AccountId> => this.removed;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  begin(): RemovalTicket {
    this.ticketCount += 1;
    const ticket = this.ticketCount;
    const since = this.generation;
    this.open.set(ticket, since);
    return {
      removedSince: () => this.removedAfter(since),
      settle: () => {
        this.open.delete(ticket);
        this.prune();
      },
    };
  }

  pending(): ReadonlySet<AccountId> {
    return new Set(this.removals.map(({ accountId }) => accountId));
  }

  private removedAfter(since: number): ReadonlySet<AccountId> {
    return new Set(
      this.removals
        .filter(({ generation }) => generation > since)
        .map(({ accountId }) => accountId),
    );
  }

  private prune(): void {
    const oldest = Math.min(this.generation, ...this.open.values());
    this.removals = this.removals.filter(({ generation }) => generation > oldest);
  }
}

export const useRemovalLog = (): RemovalLog => useAppServices().removals;
