import type { ThreadId } from '@relay/shared';
import type { ProblemLog } from '../../platform/background-time';
import { isEntry, JournalEntryStore, type JournalListing } from './journal-entry-store';
import type { JournalFiles } from './journal-files';
import {
  editableBy,
  editedEntry,
  type ReopenOutcome,
  resendableBy,
  STALE_REOPEN,
} from './journal-reopen';
import {
  actedEntry,
  type DraftEdit,
  type ExpectedAttempt,
  holdsAttempt,
  type JournaledSend,
  type JournalState,
  type NewJournaledSend,
  type ReopenBasis,
  reopenedEntry,
  reopensFrom,
  type ResendAttempt,
  resentEntry,
  sendingEntry,
} from './journaled-send';
import { releasedEntry, type ThreadRelease } from './journal-thread-release';
import { KeyedSequence } from './keyed-sequence';

export class SendJournal {
  private readonly sequence = new KeyedSequence();
  private readonly listeners = new Set<() => void>();
  private readonly store: JournalEntryStore;

  constructor(
    files: JournalFiles,
    readonly owner: string,
    now: () => Date,
    log: ProblemLog = () => undefined,
  ) {
    const changed = (): void => {
      this.listeners.forEach((listener) => {
        listener();
      });
    };
    this.store = new JournalEntryStore(files, now, changed, log);
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  write(entry: NewJournaledSend): Promise<void> {
    return this.sequence.run(entry.id, () => this.store.store({ ...entry, owner: this.owner }));
  }

  read(id: string): Promise<JournaledSend | null> {
    return this.sequence.run(id, async () => {
      const loaded = await this.store.load(id);
      return isEntry(loaded) ? loaded : null;
    });
  }

  transition(id: string, state: JournalState, error: string | null = null): Promise<void> {
    return this.change(id, (entry) => ({ ...entry, state, error }));
  }

  reopen(id: string, basis: ReopenBasis): Promise<ReopenOutcome> {
    return this.sequence.run(id, async () => {
      const loaded = await this.store.load(id);
      if (!isEntry(loaded) || !reopensFrom(loaded, basis)) {
        return STALE_REOPEN;
      }
      const entry = { ...reopenedEntry(loaded), owner: this.owner };
      return this.store.store(entry).then(
        (): ReopenOutcome => ({ kind: 'reopened', entry }),
        (error: unknown): ReopenOutcome => ({ kind: 'unsaved', entry: loaded, error }),
      );
    });
  }

  resend(id: string, attempt: ResendAttempt, basis: ReopenBasis): Promise<void> {
    return this.change(id, (entry) => ({
      ...resentEntry(resendableBy(entry, basis), attempt),
      owner: this.owner,
    }));
  }

  discardIf(id: string, basis: ReopenBasis): Promise<boolean> {
    return this.sequence.run(id, async () => {
      const loaded = await this.store.load(id);
      if (!isEntry(loaded) || !editableBy(loaded, basis)) {
        return false;
      }
      await this.store.delete(id);
      return true;
    });
  }

  transitionIf(id: string, expected: ExpectedAttempt, state: JournalState): Promise<boolean> {
    return this.changeIf(id, expected, (entry) => this.store.store({ ...entry, state }));
  }

  beginSending(id: string, messageIdHeader: string, actedAfter: boolean): Promise<boolean> {
    return this.changeIf(id, { messageIdHeader, state: 'pending' }, (entry) =>
      this.store.store(sendingEntry(entry, actedAfter)),
    );
  }

  removeIf(id: string, expected: ExpectedAttempt): Promise<boolean> {
    return this.changeIf(id, expected, () => this.store.delete(id));
  }

  saveDraft(id: string, edit: DraftEdit, basis: ReopenBasis): Promise<void> {
    return this.sequence.run(id, async () => {
      const edited = editedEntry(await this.store.load(id), edit, basis);
      if (edited === null) {
        return;
      }
      await this.store.store({ ...edited, owner: this.owner });
    });
  }

  markActed(threadId: ThreadId, except: ReadonlySet<string> = new Set()): Promise<void> {
    return this.rewriteEach((entry) =>
      except.has(entry.id) || entry.replied?.threadId !== threadId ? null : actedEntry(entry),
    );
  }

  releaseThread(release: ThreadRelease): Promise<void> {
    return this.rewriteEach((entry) => releasedEntry(entry, release));
  }

  remove(id: string): Promise<void> {
    return this.sequence.run(id, () => this.store.delete(id));
  }

  discardUnreadable(id: string): Promise<void> {
    return this.sequence.run(id, () => this.store.discardUnreadable(id));
  }

  async list(): Promise<JournalListing> {
    const ids = await this.store.ids();
    const loaded = await Promise.all(
      ids.map((id) => this.sequence.run(id, () => this.store.loadForListing(id))),
    );
    const kept = ids.filter((_id, index) => loaded[index] === 'unreadable');
    const setAside = await this.store.setAsideIds();
    return { entries: loaded.filter(isEntry), unreadable: [...new Set([...setAside, ...kept])] };
  }

  private async rewriteEach(
    rewrite: (entry: JournaledSend) => JournaledSend | null,
  ): Promise<void> {
    const ids = await this.store.ids();
    await Promise.all(
      ids.map((id) =>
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

  private change(id: string, next: (entry: JournaledSend) => JournaledSend): Promise<void> {
    return this.sequence.run(id, async () => {
      const loaded = await this.store.load(id);
      if (!isEntry(loaded)) {
        throw new Error(`The send journal entry ${id} is ${loaded}`);
      }
      await this.store.store(next(loaded));
    });
  }

  private changeIf(
    id: string,
    expected: ExpectedAttempt,
    apply: (entry: JournaledSend) => Promise<void>,
  ): Promise<boolean> {
    return this.sequence.run(id, async () => {
      const loaded = await this.store.load(id);
      if (!isEntry(loaded) || !holdsAttempt(loaded, expected)) {
        return false;
      }
      await apply(loaded);
      return true;
    });
  }
}
