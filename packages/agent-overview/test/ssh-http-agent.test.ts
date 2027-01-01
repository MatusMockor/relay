import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { NodeHttpTransport } from '../src';
import { SshHttpAgent } from '../src/ssh/ssh-http-agent';
import { PaperclipStub } from './support/paperclip-stub';
import { sshFile } from './support/paperclip-work-world';

let stub: PaperclipStub;
let folder: string;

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

it('replaces an old connection between requests, never during one', async () => {
  const agent = new SshHttpAgent({
    target: { host: 'box.test', user: null, port: null },
    servicePort: stub.port,
    sshFile,
    limits: { commandMs: 10_000, reuseMs: 400 },
  });
  const transport = new NodeHttpTransport({ agent });
  const url = new URL(`http://127.0.0.1:${String(stub.port)}/api/companies`);
  const read = () => transport.send({ method: 'GET', url, signal: new AbortController().signal });
  const connections = async () =>
    (await readFile(join(folder, 'calls.log'), 'utf8')).trim().split('\n').length;
  await read();
  await read();
  expect(await connections()).toBe(1);
  await new Promise((resolve) => setTimeout(resolve, 450));
  expect((await read()).status).toBe(200);
  expect(await connections()).toBe(2);
  agent.destroy();
});
