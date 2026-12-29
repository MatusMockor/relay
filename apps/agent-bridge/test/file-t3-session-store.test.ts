import { chmod, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { T3Session } from '@relay/agent-launch';
import { describe, expect, it } from 'vitest';
import { FileT3SessionStore } from '../src/secrets/file-t3-session-store';
import { temporaryDirectory } from './support/temporary-directory';

const FILE = 't3-session.json';

const session: T3Session = {
  accessToken: 'test-access-token',
  expiresAt: '2027-01-28T10:00:00.000Z',
  environmentId: 'env-1',
  resource: 'http://127.0.0.1:3773/mcp',
  grantedMode: 'approval-required',
};

describe('FileT3SessionStore', () => {
  it('keeps the session in a file only the owner can read', async () => {
    const dataDir = await temporaryDirectory();
    const store = new FileT3SessionStore(join(dataDir, 'new'));
    expect(await store.load()).toBeNull();

    await store.save(session);

    expect(await store.load()).toEqual(session);
    expect((await stat(join(dataDir, 'new', FILE))).mode & 0o777).toBe(0o600);
    expect((await stat(join(dataDir, 'new'))).mode & 0o777).toBe(0o700);
  });

  it('replaces the session and leaves no temporary files', async () => {
    const dataDir = await temporaryDirectory();
    const store = new FileT3SessionStore(dataDir);
    const sessions = Array.from({ length: 10 }, (_, index) => ({
      ...session,
      accessToken: `test-token-${index}`,
    }));
    await Promise.all(sessions.map((next) => store.save(next)));

    expect(sessions).toContainEqual(await store.load());
    expect(await readdir(dataDir)).toEqual([FILE]);
  });

  it('keeps the old session when the new one cannot be written', async () => {
    const dataDir = await temporaryDirectory();
    const store = new FileT3SessionStore(dataDir);
    await store.save(session);
    await chmod(dataDir, 0o500);
    await expect(store.save({ ...session, accessToken: 'other' })).rejects.toThrow();
    await chmod(dataDir, 0o700);

    expect(await store.load()).toEqual(session);
  });

  it('clears the session, also when there is none', async () => {
    const store = new FileT3SessionStore(await temporaryDirectory());
    await store.save(session);
    await store.clear();
    await store.clear();
    expect(await store.load()).toBeNull();
  });

  it('loads a session saved before its address was stored, without an address', async () => {
    const dataDir = await temporaryDirectory();
    const { resource: _resource, ...older } = session;
    await writeFile(join(dataDir, FILE), JSON.stringify(older), { mode: 0o600 });
    expect(await new FileT3SessionStore(dataDir).load()).toEqual({ ...session, resource: '' });
  });

  it('refuses a file that other users can read', async () => {
    const dataDir = await temporaryDirectory();
    const store = new FileT3SessionStore(dataDir);
    await store.save(session);
    await chmod(join(dataDir, FILE), 0o644);
    await expect(store.load()).rejects.toThrow('chmod 600');
  });

  it.each(['test-access-token', '{"accessToken":"test-access-token"}', ''])(
    'reports a damaged file without its content: %j',
    async (content) => {
      const dataDir = await temporaryDirectory();
      await writeFile(join(dataDir, FILE), content, { mode: 0o600 });
      await expect(new FileT3SessionStore(dataDir).load()).rejects.toThrow(
        /^(?!.*test-access-token).*poškodený/,
      );
      expect(await readFile(join(dataDir, FILE), 'utf8')).toBe(content);
    },
  );
});
