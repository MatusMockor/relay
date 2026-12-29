import { chmod, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { acquireInstanceLock, AlreadyRunningError } from '../../src/instance/instance-lock';
import { temporaryDirectory } from '../support/temporary-directory';

describe('the lock of a running service', () => {
  it('is held by one owner and free again after a release', async () => {
    const directory = await temporaryDirectory();
    const first = await acquireInstanceLock([directory, directory]);

    await expect(acquireInstanceLock([directory])).rejects.toBeInstanceOf(AlreadyRunningError);
    await expect(acquireInstanceLock([directory])).rejects.toThrow('naraz môže bežať iba jedna');
    first.release();

    (await acquireInstanceLock([directory])).release();
  });

  it('frees the first directory when the second one is taken', async () => {
    const [free, taken] = [await temporaryDirectory(), await temporaryDirectory()];
    const other = await acquireInstanceLock([taken]);

    await expect(acquireInstanceLock([free, taken])).rejects.toBeInstanceOf(AlreadyRunningError);

    (await acquireInstanceLock([free])).release();
    other.release();
  });

  it('is a private file and refuses one open to others', async () => {
    const directory = await temporaryDirectory();
    (await acquireInstanceLock([directory])).release();
    const path = join(directory, 'agent-bridge.lock');
    expect((await stat(path)).mode & 0o777).toBe(0o600);

    await chmod(path, 0o644);
    await expect(acquireInstanceLock([directory])).rejects.toThrow('chmod 600');
  });
});
