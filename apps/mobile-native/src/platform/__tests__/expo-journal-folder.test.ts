import { Directory, Paths } from 'expo-file-system';
import { newEntry } from '../../../test/support/journal-entries';
import { JOURNAL_FOLDER, VersionedJournalFiles } from '../../features/compose/journal-files';
import { SendJournal } from '../../features/compose/send-journal';
import { ExpoJournalFolder } from '../expo-journal-folder';

const root = new Directory(Paths.document, JOURNAL_FOLDER);

describe('ExpoJournalFolder', () => {
  afterEach(() => {
    if (root.exists) {
      root.delete();
    }
  });

  it('keeps one readable version of an entry across writes', async () => {
    const journal = new SendJournal(
      new VersionedJournalFiles(new ExpoJournalFolder()),
      'process-a',
      () => new Date(),
    );

    await journal.write(newEntry('send-1'));
    await journal.transition('send-1', 'sending');

    expect(root.list().map(({ name }) => name)).toEqual(['send-1.2.json']);
    expect((await journal.list()).entries).toEqual([
      expect.objectContaining({ id: 'send-1', state: 'sending' }),
    ]);
  });

  it('refuses to rename onto an existing file', async () => {
    const folder = new ExpoJournalFolder();
    await folder.writeText('a.tmp', 'nový');
    await folder.writeText('a.1.json', 'starý');

    await expect(folder.renameNew('a.tmp', 'a.1.json')).rejects.toThrow();
    expect(await folder.readText('a.1.json')).toBe('starý');
  });
});
