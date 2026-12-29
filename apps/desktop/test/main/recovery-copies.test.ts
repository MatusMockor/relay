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
  draftId: null,
  draftUpdatedAt: null,
  stage: 'writing',
  messageIdHeader: null,
  savedAt: '2026-12-29T10:00:00.000Z',
});

describe('recovery copies of unsaved mail', () => {
  let dir: TempDir;
  let path: string;
  let open: Set<string>;

  beforeEach(async () => {
    dir = await createTempDir();
    path = dir.file('unsaved-mail.json');
    open = new Set(['1', '2']);
  });
  afterEach(() => dir.remove());

  const relay = () => {
    const routers = composeIpc({
      app: appMetadata,
      recoveryCopies: new WindowRecoveryCopies(new JsonRecoveryCopyRepository(path), (ownerId) =>
        open.has(ownerId),
      ),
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

    open.delete('1');
    expect(await windowOf('2').list()).toEqual([copy]);
    await windowOf('2').remove(copy.id);
    expect(JSON.parse(await readFile(path, 'utf8'))).toEqual([]);
  });
});
