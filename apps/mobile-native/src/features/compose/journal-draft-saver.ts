import type { DraftContent } from '@relay/shared';
import type { DraftEdit, ReopenBasis } from './journaled-send';
import type { ReleasedThreads } from './released-threads';
import type { SendJournal } from './send-journal';

export const JOURNAL_DRAFT_DEBOUNCE_MS = 500;

type TimerHandle = ReturnType<typeof setTimeout>;

export interface Timers {
  readonly start: (run: () => void, delayMs: number) => TimerHandle;
  readonly stop: (handle: TimerHandle) => void;
}

export const systemTimers: Timers = {
  start: (run, delayMs) => setTimeout(run, delayMs),
  stop: (handle) => {
    clearTimeout(handle);
  },
};

interface PendingEdit {
  readonly edit: DraftEdit;
  readonly basis: ReopenBasis;
  readonly timer: TimerHandle;
}

export type DraftSaveFailure = (id: string, error: unknown) => void;

export class JournalDraftSaver {
  private readonly pending = new Map<string, PendingEdit>();
  private readonly writing = new Set<Promise<void>>();

  constructor(
    private readonly journal: SendJournal,
    private readonly timers: Timers,
    private readonly failed: DraftSaveFailure = () => undefined,
    private readonly releases: ReleasedThreads | null = null,
  ) {}

  save(id: string, edit: DraftEdit, basis: ReopenBasis): void {
    this.cancel(id);
    const timer = this.timers.start(() => {
      this.writePending(id);
    }, JOURNAL_DRAFT_DEBOUNCE_MS);
    this.pending.set(id, { edit, basis, timer });
  }

  queuedDrafts(): readonly DraftContent[] {
    return [...this.pending.values()].map(({ edit }) => edit.draft);
  }

  async flush(): Promise<void> {
    [...this.pending.keys()].forEach((id) => {
      this.writePending(id);
    });
    await Promise.all([...this.writing]);
  }

  private cancel(id: string): void {
    const earlier = this.pending.get(id);
    if (earlier === undefined) {
      return;
    }
    this.timers.stop(earlier.timer);
    this.pending.delete(id);
  }

  private writePending(id: string): void {
    const entry = this.pending.get(id);
    if (entry === undefined) {
      return;
    }
    this.cancel(id);
    const edit = this.releases?.edit(entry.edit) ?? entry.edit;
    const write = this.journal.saveDraft(id, edit, entry.basis).catch((error: unknown) => {
      this.failed(id, error);
    });
    this.writing.add(write);
    void write.finally(() => {
      this.writing.delete(write);
    });
  }
}
