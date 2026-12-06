import { Directory, File, Paths } from 'expo-file-system';
import { JOURNAL_FOLDER, type JournalFolder } from '../features/compose/journal-files';

export class ExpoJournalFolder implements JournalFolder {
  private readonly root = new Directory(Paths.document, JOURNAL_FOLDER);

  names(): Promise<readonly string[]> {
    if (!this.root.exists) {
      return Promise.resolve([]);
    }
    return Promise.resolve(this.root.list().map(({ name }) => name));
  }

  async readText(name: string): Promise<string | null> {
    const file = new File(this.root, name);
    if (!file.exists) {
      return null;
    }
    return file.text();
  }

  async writeText(name: string, text: string): Promise<void> {
    if (!this.root.exists) {
      this.root.create({ intermediates: true });
    }
    await new File(this.root, name).write(text);
  }

  async renameNew(from: string, to: string): Promise<void> {
    await new File(this.root, from).move(new File(this.root, to));
  }

  delete(name: string): Promise<void> {
    const file = new File(this.root, name);
    if (file.exists) {
      file.delete();
    }
    return Promise.resolve();
  }
}
