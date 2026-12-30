import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { PaperclipConnection } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PaperclipAgentSource } from '../src/paperclip/paperclip-agent-source';
import { PaperclipStub } from './support/paperclip-stub';
import { run } from './support/paperclip-work';
import { NOW, readSource, statesByTitle } from './support/reading';

const sshFile = fileURLToPath(new URL('./support/ssh-stub.mjs', import.meta.url));

describe('PaperclipAgentSource over SSH', () => {
  let stub: PaperclipStub;
  let folder: string;

  const ssh = (host: string, servicePort = stub.port): PaperclipConnection => ({
    kind: 'ssh',
    target: { host, user: 'demo', port: 2222 },
    servicePort,
  });

  const sourceWith = (
    connection: PaperclipConnection,
    webUrl: string | null = 'http://127.0.0.1:43100',
    file = sshFile,
  ) => new PaperclipAgentSource({ config: { connection, webUrl }, sshFile: file, now: () => NOW });

  beforeEach(async () => {
    stub = await new PaperclipStub().start();
    folder = await mkdtemp(join(tmpdir(), 'relay-ssh-'));
    vi.stubEnv('SSH_STUB_LOG', join(folder, 'calls.log'));
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    await stub.stop();
    await rm(folder, { recursive: true });
  });

  it('reads Paperclip through a fixed command and reuses connections', async () => {
    stub.live = [run(1, 'running')];
    const snapshot = await readSource(sourceWith(ssh('box.test')));
    expect(snapshot.status).toBe('ok');
    expect(statesByTitle(snapshot.runs)).toEqual({ 'Úloha 1': 'working' });
    expect([...stub.hosts]).toEqual([`127.0.0.1:${String(stub.port)}`]);
    const calls = (await readFile(join(folder, 'calls.log'), 'utf8'))
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line) as string[]);
    expect(calls.length).toBeLessThanOrEqual(2);
    expect(calls[0]?.slice(-7)).toEqual([
      '-p',
      '2222',
      '--',
      'demo@box.test',
      'nc',
      '127.0.0.1',
      String(stub.port),
    ]);
    expect(calls[0]).toContain('BatchMode=yes');
  });

  it.each([
    ['locked.test', 'signInRequired', 'SSH server odmietol prihlásenie kľúčom.'],
    [
      'unknown.test',
      'signInRequired',
      'SSH server nie je overený. Pripoj sa naň raz cez Terminál.',
    ],
    ['down.test', 'offline', 'SSH server je nedostupný.'],
  ])('explains why %s cannot be used', async (host, status, detail) => {
    expect(await readSource(sourceWith(ssh(host)))).toMatchObject({ status, detail, runs: [] });
  });

  it('tells apart a stopped service from an unreachable server', async () => {
    const { port } = stub;
    await stub.stop();
    expect(await readSource(sourceWith(ssh('box.test', port)))).toMatchObject({
      status: 'offline',
      detail: 'Služba na SSH serveri neodpovedá.',
    });
  });

  it('says when ssh is not installed', async () => {
    const source = sourceWith(ssh('box.test'), null, join(folder, 'missing'));
    expect(await readSource(source)).toMatchObject({
      status: 'offline',
      detail: 'Na tomto počítači chýba program ssh.',
    });
  });
});
