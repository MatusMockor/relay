import type { SourceContainer } from '@relay/agent-launch';
import { describe, expect, it, onTestFinished } from 'vitest';
import { SqliteMessageArchiveRepository, openBridgeDatabase } from '../src/persistence';
import { container, sourceMessage } from './support/source-fixtures';
import { temporaryDirectory } from './support/temporary-directory';

const ARCHIVED_AT = '2026-12-29T12:00:00.000Z';

const openArchive = async (): Promise<SqliteMessageArchiveRepository> => {
  const database = await openBridgeDatabase(await temporaryDirectory());
  onTestFinished(() => {
    database.close();
  });
  return new SqliteMessageArchiveRepository(database.db);
};

describe('SqliteMessageArchiveRepository', () => {
  it('finds text regardless of case, newest first, up to the limit', async () => {
    const archive = await openArchive();
    const oldest = sourceMessage({ id: '1', sentAt: '2026-12-29T10:00:00.000Z' });
    const newest = sourceMessage({
      id: '2',
      text: 'export znova',
      sentAt: '2026-12-29T13:00:00.000+02:00',
    });
    const middle = sourceMessage({
      id: '3',
      text: 'EXPORT ok',
      sentAt: '2026-12-29T10:30:00.000Z',
    });
    const other = sourceMessage({ id: '4', text: 'niečo iné' });
    await archive.save(container, [oldest, newest, middle, other], ARCHIVED_AT);

    expect(await archive.search('Export', 2)).toEqual([
      { container, message: newest },
      { container, message: middle },
    ]);
  });

  it('ignores diacritics and needs every word', async () => {
    const archive = await openArchive();
    const message = sourceMessage({ text: 'Nefunguje mi prihlásenie, padá to s chybou' });
    await archive.save(container, [message], ARCHIVED_AT);

    expect(await archive.search('prihlasenie PADÁ', 10)).toHaveLength(1);
    expect(await archive.search('prihlasenie export', 10)).toEqual([]);
  });

  it('treats wildcard characters as plain separators', async () => {
    const archive = await openArchive();
    await archive.save(container, [sourceMessage({ text: 'user_name je 100%' })], ARCHIVED_AT);

    expect(await archive.search('user_name', 10)).toHaveLength(1);
    expect(await archive.search('100%', 10)).toHaveLength(1);
    expect(await archive.search('user_xname', 10)).toEqual([]);
    expect(await archive.search('%', 10)).toEqual([]);
    expect(await archive.search('  ', 10)).toEqual([]);
  });

  it('replaces a message archived again and separates containers', async () => {
    const archive = await openArchive();
    const other: SourceContainer = { ...container, containerId: 'channel-2' };
    const edited = sourceMessage({ text: 'text upravený' });
    const elsewhere = sourceMessage({ text: 'text inde', sentAt: '2026-12-29T09:00:00.000Z' });
    await archive.save(container, [sourceMessage({ text: 'text pôvodný' })], ARCHIVED_AT);
    await archive.save(container, [edited], ARCHIVED_AT);
    await archive.save(other, [elsewhere], ARCHIVED_AT);

    expect(await archive.search('text', 10)).toEqual([
      { container, message: edited },
      { container: other, message: elsewhere },
    ]);
    expect(await archive.search('povodny', 10)).toEqual([]);
  });

  it('saves all messages or none', async () => {
    const archive = await openArchive();
    const broken = sourceMessage({ id: '2', sentAt: 'nie je dátum' });
    await expect(archive.save(container, [sourceMessage(), broken], ARCHIVED_AT)).rejects.toThrow();
    expect(await archive.search('export', 10)).toEqual([]);
  });
});
