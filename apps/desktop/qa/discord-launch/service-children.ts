import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { AppSession } from '../scenarios/app-session';

const ENTRY = resolve(import.meta.dirname, '../../out/main/discord-bridge-service.js');

const readOrEmpty = (path: string): Promise<string> => readFile(path, 'utf8').catch(() => '');

const commandLineOf = (pid: number): Promise<string> => readOrEmpty(`/proc/${String(pid)}/cmdline`);

const parentOf = async (pid: number): Promise<number> => {
  const stat = await readOrEmpty(`/proc/${String(pid)}/stat`);
  return Number(stat.slice(stat.lastIndexOf(')') + 1).split(' ')[2]);
};

export const isService = async (pid: number): Promise<boolean> =>
  (await commandLineOf(pid)).split('\0').includes(ENTRY);

export const servicesOf = async ({ app }: Pick<AppSession, 'app'>): Promise<number[]> => {
  const relay = app.electron.process().pid;
  assert.ok(relay !== undefined, 'Relay of this run has a process');
  const pids = (await readdir('/proc')).filter((name) => /^\d+$/.test(name)).map(Number);
  const matches = await Promise.all(
    pids.map(async (pid) => (await parentOf(pid)) === relay && (await isService(pid))),
  );
  return pids.filter((_pid, index) => matches[index]);
};

export const onlyServiceOf = async (session: Pick<AppSession, 'app'>): Promise<number> => {
  const [service, ...others] = await servicesOf(session);
  assert.ok(service !== undefined, 'Relay of this run has its service');
  assert.deepEqual(others, [], 'Relay of this run has only one service');
  return service;
};

export const exposesAny = async (pid: number, secrets: readonly string[]): Promise<boolean> => {
  const environment = await readOrEmpty(`/proc/${String(pid)}/environ`);
  const visible = `${await commandLineOf(pid)}${environment}`;
  return visible === '' || secrets.some((secret) => visible.includes(secret));
};
