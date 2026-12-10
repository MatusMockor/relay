import type { ThreadId } from '@relay/shared';
import { isEntry, type JournalEntryStore } from './journal-entry-store';
import { releasedEntry, type ThreadRelease, unrepliedEntry } from './journal-thread-release';
import { actedEntry, holdsAttempt, type JournaledSend } from './journaled-send';
import type { KeyedSequence } from './keyed-sequence';

type Rewrite = (entry: JournaledSend) => JournaledSend | null;

export class ThreadEntryRewrites {
  constructor(
    private readonly store: JournalEntryStore,
    private readonly sequence: KeyedSequence,
  ) {}

  markActed(threadId: ThreadId, except: ReadonlySet<string>): Promise<void> {
    return this.each(
      (entry) => (entry.replied?.threadId === threadId ? actedEntry(entry) : null),
      except,
    );
  }

  release(release: ThreadRelease): Promise<void> {
    return this.each((entry) => releasedEntry(entry, release), new Set());
  }

  dropReplies(threadId: ThreadId): Promise<void> {
    return this.each((entry) => unrepliedEntry(entry, threadId), new Set());
  }

  releaseSending(
    id: string,
    messageIdHeader: string,
    release: ThreadRelease,
  ): Promise<JournaledSend | null> {
    return this.sequence.run(id, async () => {
      const loaded = await this.store.load(id);
      if (!isEntry(loaded) || !holdsAttempt(loaded, { messageIdHeader, state: 'sending' })) {
        return null;
      }
      const released = releasedEntry(loaded, release);
      if (released === null) {
        return loaded;
      }
      await this.store.store(released);
      return released;
    });
  }

  private async each(rewrite: Rewrite, skipped: ReadonlySet<string>): Promise<void> {
    const ids = await this.store.ids();
    await Promise.all(
      ids
        .filter((id) => !skipped.has(id))
        .map((id) =>
          this.sequence.run(id, async () => {
            const loaded = await this.store.load(id);
            const next = isEntry(loaded) ? rewrite(loaded) : null;
            if (next === null) {
              return;
            }
            await this.store.store(next);
          }),
        ),
    );
  }
}
