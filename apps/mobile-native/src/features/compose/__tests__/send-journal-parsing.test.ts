import { readdirSync } from 'node:fs';
import {
  attemptId,
  journalOn,
  newEntry,
  sampleDraft,
} from '../../../../test/support/journal-entries';
import {
  tempJournalFolder,
  type TempJournalFolder,
} from '../../../../test/support/node-journal-folder';

const LARGE_BODY = 'Ďakujem za ponuku, posielam podklady. '.repeat(55_000);
const LARGE_TEXT = 1_000_000;

describe('SendJournal parsing', () => {
  let temp: TempJournalFolder;

  beforeEach(() => {
    temp = tempJournalFolder();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    temp.cleanup();
  });

  it('moves a large draft through its states without parsing its own writes again', async () => {
    const journal = journalOn(temp.folder);
    const parse = jest.spyOn(JSON, 'parse');
    const attempt = { messageIdHeader: attemptId(1), state: 'delivered' } as const;

    await journal.write(newEntry('send-1', { draft: sampleDraft({ body: LARGE_BODY }) }));
    expect(await journal.beginSending('send-1', attemptId(1), false)).toBe(true);
    await journal.transition('send-1', 'delivered');
    const delivered = await journal.read('send-1');
    expect(await journal.removeIf('send-1', attempt)).toBe(true);

    expect(delivered).toEqual(expect.objectContaining({ state: 'delivered' }));
    expect(delivered?.draft.body).toBe(LARGE_BODY);
    expect(parse.mock.calls.filter(([text]) => text.length > LARGE_TEXT)).toEqual([]);
    expect(readdirSync(temp.folder.path)).toEqual([]);
  });

  it('reads what another process wrote under the same version name', async () => {
    const journal = journalOn(temp.folder);
    const other = journalOn(temp.folder, 'process-b');
    await journal.write(newEntry('send-1', { draft: sampleDraft({ body: 'Prvý text' }) }));
    expect(await journal.read('send-1')).toEqual(expect.objectContaining({ owner: 'process-a' }));

    await other.remove('send-1');
    await other.write(newEntry('send-1', { draft: sampleDraft({ body: 'Druhý text' }) }));

    expect(readdirSync(temp.folder.path)).toEqual(['send-1.1.json']);
    const reread = await journal.read('send-1');
    expect(reread).toEqual(expect.objectContaining({ owner: 'process-b' }));
    expect(reread?.draft.body).toBe('Druhý text');
  });
});
