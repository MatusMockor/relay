import { describe, expect, it } from 'vitest';
import type { SourceContainer, SourceMessage } from '../src';
import { MemoryMessageArchiveRepository } from './support';

const ARCHIVED_AT = '2026-12-29T12:00:00.000Z';

const container: SourceContainer = {
  kind: 'discord',
  workspaceId: 'workspace-1',
  containerId: 'channel-1',
  name: 'general',
  url: null,
};

const message = (id: string, text: string, sentAt: string): SourceMessage => ({
  id,
  author: 'Author',
  sentAt,
  text,
  url: null,
  repliedTo: null,
  attachments: [],
});

describe('MemoryMessageArchiveRepository', () => {
  it('finds text regardless of case, newest first, up to the limit', async () => {
    const archive = new MemoryMessageArchiveRepository();
    const oldest = message('1', 'Export padá', '2026-12-29T10:00:00.000Z');
    const newest = message('2', 'export znova', '2026-12-29T13:00:00.000+02:00');
    const middle = message('3', 'EXPORT ok', '2026-12-29T10:30:00.000Z');
    const other = message('4', 'niečo iné', '2026-12-29T11:30:00.000Z');
    await archive.save(container, [oldest, newest, middle, other], ARCHIVED_AT);

    expect(await archive.search('Export', 2)).toEqual([
      { container, message: newest },
      { container, message: middle },
    ]);
  });

  it('replaces a message archived again and separates containers', async () => {
    const archive = new MemoryMessageArchiveRepository();
    const other: SourceContainer = { ...container, containerId: 'channel-2' };
    const edited = message('1', 'text upravený', '2026-12-29T10:00:00.000Z');
    const elsewhere = message('1', 'text inde', '2026-12-29T09:00:00.000Z');
    await archive.save(container, [message('1', 'text', edited.sentAt)], ARCHIVED_AT);
    await archive.save(container, [edited], ARCHIVED_AT);
    await archive.save(other, [elsewhere], ARCHIVED_AT);

    expect(await archive.search('text', 10)).toEqual([
      { container, message: edited },
      { container: other, message: elsewhere },
    ]);
  });
});
