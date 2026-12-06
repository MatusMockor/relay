import type { JournalFiles } from './journal-files';
import { type JournaledSend, JournaledSendSchema } from './journaled-send';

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

export class JournalEntryStore {
  constructor(
    private readonly files: JournalFiles,
    private readonly now: () => Date,
    private readonly changed: () => void,
  ) {}

  ids(): Promise<readonly string[]> {
    return this.files.list();
  }

  async load(id: string): Promise<LoadedEntry> {
    const text = await this.files.read(id);
    if (text === null) {
      return 'missing';
    }
    return parseEntry(id, text) ?? 'unreadable';
  }

  async loadOrSetAside(id: string): Promise<LoadedEntry> {
    const loaded = await this.load(id);
    if (loaded === 'unreadable') {
      await this.files.setAside(id);
      this.changed();
    }
    return loaded;
  }

  async store(entry: Omit<JournaledSend, 'updatedAt'>): Promise<void> {
    const stored: JournaledSend = { ...entry, updatedAt: this.now().toISOString() };
    await this.files.writeAtomically(entry.id, JSON.stringify(stored));
    this.changed();
  }

  async delete(id: string): Promise<void> {
    await this.files.remove(id);
    this.changed();
  }
}
