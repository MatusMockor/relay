import type { Disposer, MailboxChange } from '@relay/engine';
import { DEFAULT_IDLE_OPTIONS, IdleWatcher, type IdleWatcherOptions } from './idle-watcher';
import type { ImapClientFactory } from './imap-client-factory';

export class IdleWatchers {
  private readonly watchers = new Set<IdleWatcher>();

  constructor(
    private readonly factory: ImapClientFactory,
    private readonly options: IdleWatcherOptions = DEFAULT_IDLE_OPTIONS,
  ) {}

  async watch(mailboxPath: string, onChange: (change: MailboxChange) => void): Promise<Disposer> {
    const watcher = new IdleWatcher(this.factory, mailboxPath, onChange, this.options);
    this.watchers.add(watcher);
    await watcher.start().catch(async (error: unknown) => {
      this.watchers.delete(watcher);
      await watcher.dispose();
      throw error;
    });
    return async () => {
      this.watchers.delete(watcher);
      await watcher.dispose();
    };
  }

  async disposeAll(): Promise<void> {
    const watchers = [...this.watchers];
    this.watchers.clear();
    await Promise.all(watchers.map((watcher) => watcher.dispose()));
  }
}
