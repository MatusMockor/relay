import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { T3ClientError, type T3ClientFailure, type T3LaunchInput } from '../src/ports';
import { T3McpClient } from '../src/t3/t3-mcp-client';
import { fakeProject, FakeT3Server } from './support';

let t3: FakeT3Server;
let token: string;

const clientFor = (readTimeoutMs = 5000): T3McpClient =>
  new T3McpClient({
    mcpUrl: t3.mcpUrl,
    tokens: { accessToken: () => Promise.resolve(token) },
    readTimeoutMs,
    launchTimeoutMs: 300,
  });

const failureOf = async (work: Promise<unknown>): Promise<T3ClientFailure | null> => {
  const error: unknown = await work.then(
    () => null,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(T3ClientError);
  return error instanceof T3ClientError ? error.failure : null;
};

const launchInput: T3LaunchInput = {
  projectId: 'project-1',
  title: 'Kontrola',
  message: 'text',
  modelSelection: { instanceId: 'agent-1', model: 'model-1' },
  runtimeMode: 'approval-required',
  interactionMode: 'default',
  workspaceStrategy: { type: 'root' },
  clientRequestId: 'key-1',
};

beforeEach(async () => {
  t3 = await FakeT3Server.start();
  token = t3.issueToken();
});

afterEach(async () => {
  await t3.stop();
});

describe('T3McpClient', () => {
  it.each(['json', 'sse', 'open-sse'] as const)(
    'reads validated results from a %s reply',
    async (replyAs) => {
      t3.state.replyAs = replyAs;
      t3.linkMachine({ label: 'Mac', status: 'unreachable' });
      const client = clientFor();

      const links = await client.environmentLinks();
      const page = await client.projects({ limit: 100 });
      const capabilities = await client.capabilities({});

      expect(links.environmentId).toBe('env-local');
      expect(links.links[0]).toMatchObject({ label: 'Mac', status: 'unreachable' });
      expect(page.projects[0]).toMatchObject({ id: 'project-1' });
      expect(capabilities.providers[0]).toMatchObject({ providerInstanceId: 'agent-1' });
    },
  );

  it('opens one MCP session for parallel calls and a new one after a server restart', async () => {
    const client = clientFor();
    await Promise.all([client.projects({}), client.capabilities({}), client.environmentLinks()]);
    expect(t3.state.mcpSessions.size).toBe(1);

    t3.forgetMcpSessions();
    await Promise.all([client.projects({}), client.capabilities({})]);
    expect(t3.state.mcpSessions.size).toBe(1);
  });

  it('follows a new token without being rebuilt', async () => {
    const client = clientFor();
    await client.projects({});
    t3.revokeTokens();
    expect(await failureOf(client.projects({}))).toEqual({ kind: 'sign-in-required' });

    token = t3.issueToken();
    expect((await client.projects({})).projects).toHaveLength(1);
  });

  it('tells a server that is down from a reply that was lost', async () => {
    const client = clientFor();
    await client.projects({});
    t3.failNext('t3_thread_launch', { type: 'drop-after-run' });
    expect(await failureOf(client.launch(launchInput))).toEqual({ kind: 'reply-lost' });
    expect(t3.threads).toHaveLength(1);

    await t3.stop();
    expect(await failureOf(clientFor().launch(launchInput))).toEqual({ kind: 'unreachable' });
  });

  it.each([
    { type: 'http-status', status: 502, run: true },
    { type: 'http-status', status: 202, run: true },
    { type: 'garbled-reply' },
    { type: 'delay', milliseconds: 600 },
    { type: 'rpc-error', code: -32603, message: 'Internal error' },
  ] as const)('treats $type during a launch as a lost reply', async (fault) => {
    t3.failNext('t3_thread_launch', fault);

    expect(await failureOf(clientFor().launch(launchInput))).toEqual({ kind: 'reply-lost' });
  });

  it('refuses a server that speaks another protocol version', async () => {
    t3.state.protocolVersion = '2030-01-01';

    expect(await failureOf(clientFor().projects({}))).toEqual({ kind: 'protocol' });
  });

  it('keeps the code and message of a tool refusal', async () => {
    const launch = clientFor().launch({ ...launchInput, projectId: 'missing' });

    await expect(launch).rejects.toMatchObject({
      failure: { kind: 'tool', code: 'invalid_request' },
      message: 'The project was not found.',
    });
  });

  it('reports an unknown refusal code without losing its message', async () => {
    t3.failNext('t3_project_list', { type: 'tool-error', code: 'brand_new', message: 'Nope' });

    await expect(clientFor().projects({})).rejects.toMatchObject({
      failure: { kind: 'tool', code: null },
      message: 'Nope',
    });
  });

  it('finds a thread by client request id in any project, archived ones on demand', async () => {
    const client = clientFor();
    const launched = await client.launch(launchInput);
    const lookup = { clientRequestId: 'key-1' };
    expect((await client.threadsByClientRequestId(lookup))[0]?.threadId).toBe(launched.threadId);

    for (const thread of t3.state.threads) {
      thread.archived = true;
    }
    expect(await client.threadsByClientRequestId(lookup)).toEqual([]);
    expect(await client.threadsByClientRequestId({ ...lookup, archived: true })).toHaveLength(1);
  });

  it('uploads the exact bytes and converts the expiry to an ISO time', async () => {
    const bytes = new Uint8Array([1, 2, 3, 4]);
    const client = clientFor();
    const upload = await client.prepareUpload({
      type: 'image',
      name: 'a.png',
      mimeType: 'image/png',
      sizeBytes: bytes.length,
    });
    await client.putUpload(upload, bytes);

    expect(new Date(upload.expiresAt).toISOString()).toBe(upload.expiresAt);
    expect(t3.state.uploads.get(upload.attachmentId)?.bytes).toEqual(Buffer.from(bytes));
  });

  it('sends upload bytes only to the T3 server itself', async () => {
    const elsewhere = await FakeT3Server.start();
    const client = clientFor();
    const upload = await client.prepareUpload({
      type: 'image',
      name: 'a.png',
      mimeType: 'image/png',
      sizeBytes: 4,
    });
    const foreign = `${elsewhere.origin.replace('http:', '')}${upload.relativeUrl}`;

    expect(
      await failureOf(client.putUpload({ ...upload, relativeUrl: foreign }, Buffer.alloc(4))),
    ).toEqual({ kind: 'protocol' });
    await client.putUpload({ ...upload, uploadUrl: `${elsewhere.origin}/x` }, Buffer.alloc(4));
    expect(t3.state.uploads.get(upload.attachmentId)?.bytes).toHaveLength(4);
    await elsewhere.stop();
  });

  it('pages through projects with the cursor', async () => {
    t3.state.local.projects = ['a', 'b', 'c'].map((id) => fakeProject({ id }));
    const client = clientFor();
    const first = await client.projects({ limit: 2 });
    const second = await client.projects({ limit: 2, cursor: first.nextCursor ?? 0 });

    expect([...first.projects, ...second.projects].map(({ id }) => id)).toEqual(['a', 'b', 'c']);
    expect(second.nextCursor).toBeNull();
  });

  it('refuses a plain http address outside loopback', () => {
    const tokens = { accessToken: () => Promise.resolve('x') };
    expect(() => new T3McpClient({ mcpUrl: 'http://192.0.2.1:3773/mcp', tokens })).toThrow(
      /loopback/,
    );
  });
});
