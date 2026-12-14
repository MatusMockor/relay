import type { Mailbox } from '@relay/shared/domain';
import type { SyncStateRepository } from '../../ports/sync-state-repository';
import type { CalendarPartsSink } from './calendar-parts-sink';
import { completedSyncState } from './completed-sync-state';
import type { MailboxPass } from './mailbox-pass';
import type { SyncContext } from './sync-context';

export interface CalendarHoldDeps {
  readonly syncStates: SyncStateRepository;
  readonly calendarParts: CalendarPartsSink;
}

export class CalendarHold {
  constructor(private readonly deps: CalendarHoldDeps) {}

  async holds(
    context: SyncContext,
    opened: readonly MailboxPass[],
    unopened: readonly Mailbox[] = [],
  ): Promise<boolean> {
    if (opened.some((pass) => completedSyncState(pass.state) === null)) {
      return true;
    }
    if (unopened.length > 0 && !(await this.completed(context, unopened))) {
      return true;
    }
    return this.deps.calendarParts.hasHeld(context.account);
  }

  private async completed(context: SyncContext, mailboxes: readonly Mailbox[]): Promise<boolean> {
    const states = await this.deps.syncStates.listByAccount(context.account.id);
    const done = new Set(
      states.filter((state) => completedSyncState(state) !== null).map((state) => state.mailboxId),
    );
    return mailboxes.every((mailbox) => done.has(mailbox.id));
  }
}
