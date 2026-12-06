import type { ProblemLog } from '../../platform/background-time';
import type { JournalFiles } from './journal-files';
import { type JournaledSend, JournaledSendSchema } from './journaled-send';

export interface JournalListing {
  readonly entries: readonly JournaledSend[];
  readonly unreadable: readonly string[];
}

export type LoadedEntry = JournaledSend | 'missing' | 'unreadable';

export const isEntry = (loaded: LoadedEntry): loaded is JournaledSend => typeof loaded !== 'string';

const parseEntry = (id: string, text: string): JournaledSend | null => {
  try {
    const parsed = JournaledSendSchema.safeParse(JSON.parse(text));
    return parsed.success && parsed.data.id === id ? parsed.data : null;
  } catch {
    return null;
  }
};

const readable = (stored: JournaledSend): JournaledSend => {
  const checked = JournaledSendSchema.safeParse(stored);
  if (!checked.success) {
    throw new Error(
      `The send journal entry ${stored.id} would not be readable, so it was not written`,
    );
  }
  return checked.data;
};

interface ParsedText {
  readonly text: string;
  readonly entry: JournaledSend;
}

export class JournalEntryStore {
  private readonly reported = new Set<string>();
  private readonly kept = new Map<string, number | null>();
  private readonly parsed = new Map<string, ParsedText>();

  constructor(
    private readonly files: JournalFiles,
    private readonly now: () => Date,
    private readonly changed: () => void,
    private readonly log: ProblemLog,
  ) {}

  ids(): Promise<readonly string[]> {
    return this.files.list();
  }

  async load(id: string): Promise<LoadedEntry> {
    const text = await this.files.read(id);
    if (text === null) {
      return 'missing';
    }
    return this.parsedEntry(id, text) ?? 'unreadable';
  }

  async loadOrSetAside(id: string): Promise<LoadedEntry> {
    const loaded = await this.load(id);
    if (loaded === 'unreadable') {
      await this.files.setAside(id);
      this.changed();
    }
    return loaded;
  }

  async loadForListing(id: string): Promise<LoadedEntry> {
    try {
      const loaded = await this.loadOrSetAside(id);
      this.kept.delete(id);
      return loaded;
    } catch (error) {
      await this.keep(id, error);
      return 'unreadable';
    }
  }

  async setAsideIds(): Promise<readonly string[]> {
    const ids = await this.files.setAsideIds();
    ids
      .filter((id) => !this.reported.has(id))
      .forEach((id) => {
        this.reported.add(id);
        this.log(`The send journal entry ${id} is unreadable and was set aside`);
      });
    return ids;
  }

  async discardUnreadable(id: string): Promise<void> {
    await this.files.discardSetAside(id);
    await this.discardKept(id);
    this.kept.delete(id);
    this.parsed.delete(id);
    this.changed();
  }

  async store(entry: Omit<JournaledSend, 'updatedAt'>): Promise<void> {
    const stored = readable({ ...entry, updatedAt: this.now().toISOString() });
    const text = JSON.stringify(stored);
    await this.files.writeAtomically(entry.id, text);
    this.parsed.set(entry.id, { text, entry: stored });
    this.changed();
  }

  async delete(id: string): Promise<void> {
    await this.files.remove(id);
    this.parsed.delete(id);
    this.changed();
  }

  private parsedEntry(id: string, text: string): JournaledSend | null {
    const known = this.parsed.get(id);
    if (known?.text === text) {
      return known.entry;
    }
    const entry = parseEntry(id, text);
    if (entry !== null) {
      this.parsed.set(id, { text, entry });
    }
    return entry;
  }

  private async discardKept(id: string): Promise<void> {
    const version = this.kept.get(id) ?? null;
    if (version !== null) {
      await this.files.removeVersionsUpTo(id, version);
      return;
    }
    if ((await this.load(id)) === 'unreadable') {
      await this.files.remove(id);
    }
  }

  private async keep(id: string, error: unknown): Promise<void> {
    const version = await this.files.latestVersion(id).catch(() => null);
    if (!this.kept.has(id)) {
      this.log(`The send journal entry ${id} could not be read or set aside: ${String(error)}`);
    }
    this.kept.set(id, version);
  }
}
