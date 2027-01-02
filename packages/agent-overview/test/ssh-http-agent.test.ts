import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { NodeHttpTransport } from '../src';
import { SshHttpAgent } from '../src/ssh/ssh-http-agent';
import { startStubServer, sendJson, type StubServer } from '@relay/config/test-infra';
import { ReplyHolds } from './support/reply-holds';
import { sshFile } from './support/paperclip-work-world';

let stub: StubServer;
let holds: ReplyHolds;
let folder: string;

beforeEach(async () => {
  holds = new ReplyHolds();
  stub = await startStubServer((request, _raw, response) => {
    void holds.pass(request.url ?? '').then(() => {
      sendJson(response, 200, []);
    });
  });
  folder = await mkdtemp(join(tmpdir(), 'relay-ssh-'));
  vi.stubEnv('SSH_STUB_LOG', join(folder, 'calls.log'));
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await stub.close();
  await rm(folder, { recursive: true });
});

it('replaces an old connection between requests, never during one', async () => {
  const port = Number(new URL(stub.url).port);
  const agent = new SshHttpAgent({
    target: { host: 'box.test', user: null, port: null },
    servicePort: port,
    sshFile,
    limits: { commandMs: 10_000, reuseMs: 400 },
  });
  const transport = new NodeHttpTransport({ agent });
  const read = (path: string) =>
    transport.send({
      method: 'GET',
      url: new URL(path, stub.url),
      signal: new AbortController().signal,
    });
  const connections = async () =>
    (await readFile(join(folder, 'calls.log'), 'utf8')).trim().split('\n').length;
  await read('/quick');
  await read('/quick');
  expect(await connections()).toBe(1);
  const hold = holds.hold('/slow');
  const slow = read('/slow');
  await hold.reached;
  await new Promise((resolve) => setTimeout(resolve, 450));
  hold.release();
  expect((await slow).status).toBe(200);
  expect(await connections()).toBe(1);
  expect((await read('/quick')).status).toBe(200);
  expect(await connections()).toBe(2);
  agent.destroy();
});
