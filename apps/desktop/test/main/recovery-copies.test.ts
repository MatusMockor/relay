import { readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { RecoveryCopy } from '@relay/shared';
import { AccountIdSchema } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { composeIpc } from '../../src/main/composition/compose-ipc';
import { JsonRecoveryCopyRepository } from '../../src/main/recovery/json-recovery-copy-repository';
import { WindowRecoveryCopies } from '../../src/main/recovery/window-recovery-copies';
import { createRelayBridge } from '../../src/preload/create-bridge';
import { createElectronRecoveryCopies } from '../../src/renderer/src/platform/electron-recovery-copies';
import { InMemoryIpc } from './in-memory-ipc';
import { createTempDir, type TempDir } from './support/temp-dir';

const appMetadata = {
  name: 'Relay',
  version: '0.1.40',
  isPackaged: true,
  platform: 'linux',
  electronVersion: '45.3.2',
};

const copyOf = (body: string): RecoveryCopy => ({
  id: crypto.randomUUID(),
  content: {
    accountId: AccountIdSchema.parse('3f1d7a52-4c1e-4b8a-9f43-1a2b3c4d5e6f'),
    to: [],
    cc: [],
    bcc: [],
    subject: 'Zmluva',
    body,
    inReplyToThreadId: null,
    inReplyToMessageId: null,
    attachments: [],
  },
  stage: 'writing',
  messageIdHeader: null,
  savedAt: '2026-12-29T10:00:00.000Z',
});

describe('recovery copies of unsaved mail', () => {
  let dir: TempDir;
  let path: string;
  let windows: WindowRecoveryCopies;

  beforeEach(async () => {
    dir = await createTempDir();
    path = dir.file('unsaved-mail.json');
  });
  afterEach(() => dir.remove());

  const relay = () => {
    windows = new WindowRecoveryCopies(new JsonRecoveryCopyRepository(path));
    const routers = composeIpc({
      app: appMetadata,
      recoveryCopies: windows,
    });
    return (ownerId: string) =>
      createElectronRecoveryCopies(
        createRelayBridge(new InMemoryIpc(routers, ownerId), () => `stream-${ownerId}`),
      );
  };

  it('survive a restart in a file only the owner of the computer account can read', async () => {
    const copy = copyOf('Rozpísaný mail');
    await relay()('1').put(copy);

    expect(await relay()('1').list()).toEqual([copy]);
    expect((await stat(path)).mode & 0o777).toBe(0o600);
    expect(await readdir(join(path, '..'))).toEqual(['unsaved-mail.json']);
  });

  it('ignore stored data that is not valid', async () => {
    const copy = copyOf('Platný');
    await writeFile(path, JSON.stringify([{ id: 'x' }, copy, { ...copy, content: null }]));
    expect(await relay()('1').list()).toEqual([copy]);

    await writeFile(path, '{ pokazené');
    expect(await relay()('1').list()).toEqual([]);
  });

  it('written by the previous version are still offered', async () => {
    const copy = copyOf('Zo staršej verzie');
    await writeFile(path, JSON.stringify([{ ...copy, draftId: 'draft-1', draftUpdatedAt: null }]));
    expect(await relay()('1').list()).toEqual([copy]);
  });

  it('refuse a copy that is not valid', async () => {
    const copy = { ...copyOf('Text'), id: 'x' };
    await expect(relay()('1').put(copy)).rejects.toThrow();
    expect(await relay()('1').list()).toEqual([]);
  });

  it('keep every copy when two windows write at the same time', async () => {
    const windowOf = relay();
    const mine = Array.from({ length: 10 }, (_, at) => copyOf(`A ${String(at)}`));
    const other = Array.from({ length: 10 }, (_, at) => copyOf(`B ${String(at)}`));
    await Promise.all([
      ...mine.map((copy) => windowOf('1').put(copy)),
      ...other.map((copy) => windowOf('2').put(copy)),
    ]);
    await Promise.all(mine.slice(1).map(({ id }) => windowOf('1').remove(id)));

    const left = await relay()('3').list();
    expect(left.map(({ content }) => content.body).sort()).toEqual(
      ['A 0', ...other.map(({ content }) => content.body)].sort(),
    );
  });

  it('do not let a window touch or offer the copy of another open window', async () => {
    const windowOf = relay();
    const copy = copyOf('Text okna A');
    await windowOf('1').put(copy);

    await expect(windowOf('2').remove(copy.id)).rejects.toThrow();
    await expect(windowOf('2').put({ ...copyOf('Text okna B'), id: copy.id })).rejects.toThrow();
    expect(await windowOf('2').list()).toEqual([]);
    expect(await windowOf('1').list()).toEqual([copy]);

    windows.releaseOwner('1');
    expect(await windowOf('2').list()).toEqual([copy]);
    await windowOf('2').remove(copy.id);
    expect(JSON.parse(await readFile(path, 'utf8'))).toEqual([]);
  });

  it('can be claimed by one window only, and only once', async () => {
    const windowOf = relay();
    const copy = copyOf('Text z minula');
    await windowOf('1').put(copy);
    windows.releaseOwner('1');

    const claims = await Promise.all([
      windowOf('1').claim(copy.id),
      windowOf('1').claim(copy.id),
      windowOf('2').claim(copy.id),
    ]);
    expect(claims).toEqual(['claimed', 'busy', 'busy']);
    await expect(windowOf('2').remove(copy.id)).rejects.toThrow();
    await windowOf('2').release(copy.id);
    expect(await windowOf('2').claim(copy.id)).toBe('busy');

    await windowOf('1').release(copy.id);
    expect(await windowOf('2').claim(copy.id)).toBe('claimed');
    windows.releaseOwner('2');
    expect(await windowOf('1').claim(copy.id)).toBe('claimed');
    await windowOf('1').remove(copy.id);
    expect(await windowOf('2').claim(copy.id)).toBe('gone');
  });

  it('keep unfinished input a draft would refuse, within limits', async () => {
    const long = copyOf('Text');
    const kept = { ...long, content: { ...long.content, subject: 'x'.repeat(5_000) } };
    await relay()('1').put(kept);
    expect(await relay()('1').list()).toEqual([kept]);

    const huge = { ...long, content: { ...long.content, subject: 'x'.repeat(5_000_000) } };
    await expect(relay()('1').put(huge)).rejects.toThrow();
  });
});
