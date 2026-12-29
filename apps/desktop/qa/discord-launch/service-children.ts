import { readdir, readFile } from 'node:fs/promises';

const ENTRY = 'discord-bridge-service.js';

export interface ServiceChild {
  readonly pid: string;
  readonly commandLine: string;
  readonly environment: string;
}

const readProcess = async (pid: string): Promise<ServiceChild | null> => {
  try {
    const [commandLine, environment] = await Promise.all([
      readFile(`/proc/${pid}/cmdline`, 'utf8'),
      readFile(`/proc/${pid}/environ`, 'utf8'),
    ]);
    return { pid, commandLine, environment };
  } catch (_error) {
    return null;
  }
};

export const serviceChildren = async (profileDir: string): Promise<ServiceChild[]> => {
  const pids = (await readdir('/proc')).filter((name) => /^\d+$/.test(name));
  const processes = await Promise.all(pids.map(readProcess));
  return processes
    .filter((process) => process !== null)
    .filter(
      ({ commandLine, environment }) =>
        commandLine.includes(ENTRY) && environment.includes(profileDir),
    );
};
