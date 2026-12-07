import { execFile } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { ourDevTools, parseProcesses } from './devtools-processes.ts';

const run = promisify(execFile);

const REPO_ROOT = realpathSync(
  join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..'),
);
const SHELL_PATH = join(REPO_ROOT, 'node_modules', '.pnpm', '@react-native+debugger-shell');

const terminate = (pid: number): void => {
  try {
    process.kill(pid, 'SIGTERM');
  } catch {
    return;
  }
};

export const closeDevTools = async (devServer: string): Promise<number> => {
  const { stdout } = await run('ps', ['-Ao', 'pid=,command=']).catch(() => ({ stdout: '' }));
  const found = ourDevTools(parseProcesses(stdout), devServer, SHELL_PATH);
  found.forEach(({ pid }) => {
    terminate(pid);
  });
  return found.length;
};
