import type {
  AccountId,
  FolderRefreshRequest,
  MailAccount,
  RealtimeEvent,
  SyncPhase,
} from '@relay/shared';

type Emit = (event: RealtimeEvent) => void;

export class DemoRefreshes {
  private readonly made: FolderRefreshRequest[] = [];
  private emit: Emit = () => undefined;
  private now: () => Date = () => new Date();

  constructor(private readonly durationMs = 0) {}

  get requests(): readonly FolderRefreshRequest[] {
    return [...this.made];
  }

  bind(emit: Emit, now: () => Date): void {
    this.emit = emit;
    this.now = now;
  }

  refresh(request: FolderRefreshRequest, accounts: readonly MailAccount[]): Promise<void> {
    this.made.push(request);
    const refreshed = accounts
      .map((account) => account.id)
      .filter((id) => request.accountIds === undefined || request.accountIds.includes(id));
    this.progress(refreshed, 'messages');
    return new Promise((resolve) => {
      setTimeout(() => {
        this.progress(refreshed, 'idle');
        resolve();
      }, this.durationMs);
    });
  }

  private progress(accountIds: readonly AccountId[], phase: SyncPhase): void {
    accountIds.forEach((accountId) => {
      this.emit({
        type: 'sync.progress',
        at: this.now().toISOString(),
        data: { accountId, mailboxId: null, phase, processed: 0, total: null },
      });
    });
  }
}
