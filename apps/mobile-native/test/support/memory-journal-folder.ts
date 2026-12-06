import type { JournalFolder } from '../../src/features/compose/journal-files';

export class MemoryJournalFolder implements JournalFolder {
  private readonly files = new Map<string, string>();

  names(): Promise<readonly string[]> {
    return Promise.resolve([...this.files.keys()]);
  }

  readText(name: string): Promise<string | null> {
    return Promise.resolve(this.files.get(name) ?? null);
  }

  writeText(name: string, text: string): Promise<void> {
    this.files.set(name, text);
    return Promise.resolve();
  }

  renameNew(from: string, to: string): Promise<void> {
    const text = this.files.get(from);
    expect(text).toBeDefined();
    expect(this.files.has(to)).toBe(false);
    this.files.set(to, text ?? '');
    this.files.delete(from);
    return Promise.resolve();
  }

  delete(name: string): Promise<void> {
    this.files.delete(name);
    return Promise.resolve();
  }
}
