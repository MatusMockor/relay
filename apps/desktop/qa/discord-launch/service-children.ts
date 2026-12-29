import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const ENTRY = resolve(import.meta.dirname, '../../out/main/discord-bridge-service.js');

const readOrEmpty = (path: string): Promise<string> => readFile(path, 'utf8').catch(() => '');

const commandLineOf = (pid: number): Promise<string> => readOrEmpty(`/proc/${String(pid)}/cmdline`);

export const serviceChildren = async (): Promise<number[]> => {
  const pids = (await readdir('/proc')).filter((name) => /^\d+$/.test(name)).map(Number);
  const commandLines = await Promise.all(pids.map(commandLineOf));
  return pids.filter((_pid, index) => commandLines[index]?.split('\0').includes(ENTRY));
};

export const exposesAny = async (pid: number, secrets: readonly string[]): Promise<boolean> => {
  const environment = await readOrEmpty(`/proc/${String(pid)}/environ`);
  const visible = `${await commandLineOf(pid)}${environment}`;
  return visible === '' || secrets.some((secret) => visible.includes(secret));
};
