import { readdirSync } from 'node:fs';
import { journalOn, newEntry } from '../../../../test/support/journal-entries';
import {
  tempJournalFolder,
  type TempJournalFolder,
} from '../../../../test/support/node-journal-folder';

describe('SendJournal with unreadable files', () => {
  let temp: TempJournalFolder;

  beforeEach(() => {
    temp = tempJournalFolder();
  });

  afterEach(() => {
    temp.cleanup();
  });

  it('lists a set-aside file on every listing and logs it once per launch', async () => {
    const logs: string[] = [];
    const journal = journalOn(temp.folder, 'process-a', (line) => logs.push(line));
    await journal.write(newEntry('send-ok'));
    await temp.folder.writeText('send-broken.1.json', '{"id":"send-broken","state":');

    const first = await journal.list();
    const second = await journal.list();
    const nextLaunch = await journalOn(temp.folder, 'process-b').list();

    expect(first.unreadable).toEqual(['send-broken']);
    expect(first.entries.map(({ id }) => id)).toEqual(['send-ok']);
    expect(second.unreadable).toEqual(['send-broken']);
    expect(nextLaunch.unreadable).toEqual(['send-broken']);
    expect(logs.filter((line) => line.includes('send-broken'))).toHaveLength(1);
    expect(readdirSync(temp.folder.path)).toContain('send-broken.1.unreadable.json');
  });

  it('discards a set-aside file', async () => {
    const journal = journalOn(temp.folder);
    await journal.write(newEntry('send-ok'));
    await temp.folder.writeText('send-broken.1.json', 'nie je to JSON');
    await journal.list();

    await journal.discardUnreadable('send-broken');

    const { entries, unreadable } = await journal.list();
    expect(unreadable).toEqual([]);
    expect(entries.map(({ id }) => id)).toEqual(['send-ok']);
    expect(readdirSync(temp.folder.path).filter((name) => name.includes('send-broken'))).toEqual(
      [],
    );
  });

  it('lists the healthy entries when a broken file cannot be set aside', async () => {
    const logs: string[] = [];
    const journal = journalOn(temp.folder, 'process-a', (line) => logs.push(line));
    await journal.write(newEntry('send-ok'));
    await temp.folder.writeText('send-broken.1.json', 'nie je to JSON');
    temp.folder.makeReadOnly();

    const first = await journal.list();
    const second = await journal.list();

    expect(first.entries.map(({ id }) => id)).toEqual(['send-ok']);
    expect(first.unreadable).toEqual(['send-broken']);
    expect(second.unreadable).toEqual(['send-broken']);
    expect(readdirSync(temp.folder.path)).toContain('send-broken.1.json');
    expect(logs.filter((line) => line.includes('could not be read or set aside'))).toHaveLength(1);
  });

  it('discards a broken file that could not be set aside and keeps readable entries', async () => {
    const journal = journalOn(temp.folder);
    await journal.write(newEntry('send-ok'));
    await temp.folder.writeText('send-broken.1.json', 'nie je to JSON');
    temp.folder.makeReadOnly();
    await journal.list();
    temp.folder.makeWritable();

    await journal.discardUnreadable('send-broken');
    await journal.discardUnreadable('send-ok');

    expect(readdirSync(temp.folder.path)).toEqual(['send-ok.1.json']);
  });
});
