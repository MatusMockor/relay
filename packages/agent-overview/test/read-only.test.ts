import { EMPTY_AGENT_OVERVIEW_CONFIG } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  type AgentSource,
  AgentSourceCollector,
  createAgentSources,
  HermesAuthClient,
  type HermesCredentials,
  HermesSession,
  NodeHttpTransport,
  type T3Credentials,
} from '../src';
import { type HermesReadMethod, HermesSocket } from '../src/hermes/hermes-socket';
import type { HermesWorkMethod } from '../src/hermes/work/hermes-work-methods';
import { HermesWorkSocket } from '../src/hermes/work/hermes-work-socket';
import { AllowlistTransport } from '../src/http/allowlist-transport';
import { sshForwardArguments } from '../src/ssh/ssh-command';
import { T3McpClient, type T3ReadTool } from '../src/t3/t3-mcp-client';
import { createT3AuthTransport, createT3ReadTransport } from '../src/t3/t3-transport';
import { HermesStub } from './support/hermes-stub';
import { MemoryCredentials } from './support/memory-credentials';
import { COMPANY_ID, PaperclipStub } from './support/paperclip-stub';

const { signal } = new AbortController();

const hermesDoor = async () => {
  const hermes = await new HermesStub().start();
  const auth = new HermesAuthClient(new NodeHttpTransport(), {
    baseUrl: hermes.url,
    signInProvider: 'sample',
  });
  const ticket = (await auth.ticket('access-1', signal)) ?? '';
  return { hermes, ticket, url: new URL('/api/ws', hermes.url.replace('http:', 'ws:')) };
};

describe('read-only client layer', () => {
  let stub: PaperclipStub;

  beforeEach(async () => {
    stub = await new PaperclipStub().start();
  });

  afterEach(async () => {
    await stub.stop();
  });

  it.each([
    ['POST', `/api/companies/${COMPANY_ID}/live-runs`],
    ['GET', `/api/companies/${COMPANY_ID}/provider-traces`],
    ['GET', `/api/companies/${COMPANY_ID}/live-runs?minCount=5`],
    ['GET', `/api/companies/${COMPANY_ID}/live-runs/../provider-traces`],
  ] as const)('refuses %s %s before it leaves the app', async (method, path) => {
    const transport = new AllowlistTransport(new NodeHttpTransport(), stub.url, [
      { method: 'GET', path: /^\/api\/companies\/[0-9a-f-]{36}\/live-runs$/, params: ['limit'] },
    ]);
    const call = transport.send({ method, url: new URL(path, stub.url), signal });
    await expect(call).rejects.toMatchObject({ name: 'ForbiddenCallError' });
    expect(stub.requests).toEqual([]);
  });

  it('refuses another origin', async () => {
    const transport = new AllowlistTransport(new NodeHttpTransport(), 'https://allowed.test', [
      { method: 'GET', path: /.*/ },
    ]);
    const call = transport.send({ method: 'GET', url: new URL(stub.url), signal });
    await expect(call).rejects.toMatchObject({ name: 'ForbiddenCallError' });
  });

  it('refuses T3 Code tools that change something', async () => {
    const client = new T3McpClient({
      transport: new NodeHttpTransport(),
      mcpUrl: `${stub.url}/mcp`,
      accessToken: 'token',
    });
    const forbidden: string = 't3_thread_send';
    const call = client.call(forbidden as T3ReadTool, {}, z.unknown(), signal);
    await expect(call).rejects.toMatchObject({ name: 'ForbiddenCallError' });
    expect(stub.requests).toEqual([]);
  });

  it.each([
    ['reading', createT3ReadTransport, '/oauth/mcp/register'],
    ['reading', createT3ReadTransport, '/oauth/mcp/token'],
    ['reading', createT3ReadTransport, '/oauth/mcp/revoke'],
    ['signing in', createT3AuthTransport, '/mcp'],
  ])('keeps T3 Code %s apart: %o %s', async (_name, createTransport, path) => {
    const transport = createTransport(new NodeHttpTransport(), `${stub.url}/mcp`);
    const call = transport.send({ method: 'POST', url: new URL(path, stub.url), signal });
    await expect(call).rejects.toMatchObject({ name: 'ForbiddenCallError' });
    expect(stub.requests).toEqual([]);
  });

  it.each(['prompt.submit', 'session.resume', 'session.transcript', 'session.detach'])(
    'refuses the Hermes method %s in the overview',
    async (method) => {
      const { hermes, url, ticket } = await hermesDoor();
      const socket = await HermesSocket.open(url, ticket, signal);
      const call = socket.call(method as HermesReadMethod, {}, z.unknown());
      await expect(call).rejects.toMatchObject({ name: 'ForbiddenCallError' });
      expect(hermes.calls).toEqual([]);
      socket.close();
      await hermes.stop();
    },
  );

  it.each(['session.delete', 'session.close', 'session.mutate', 'config.set', 'vault.code'])(
    'refuses the Hermes method %s also in an open conversation',
    async (method) => {
      const { hermes, url, ticket } = await hermesDoor();
      const socket = await HermesWorkSocket.open(url, ticket, signal, signal);
      const call = socket.call(method as HermesWorkMethod, {}, z.unknown());
      await expect(call).rejects.toMatchObject({ name: 'ForbiddenCallError' });
      expect(hermes.calls).toEqual([]);
      socket.close();
      await hermes.stop();
    },
  );
});

describe('sshForwardArguments', () => {
  it.each(['-oProxyCommand=x', 'host;id', 'a b', '$(id)', ''])('refuses host %j', (host) => {
    expect(() => sshForwardArguments({ host, user: null, port: null }, 3100)).toThrow();
  });

  it('refuses a bad user and a bad port', () => {
    expect(() => sshForwardArguments({ host: 'box', user: '-l', port: null }, 3100)).toThrow();
    expect(() => sshForwardArguments({ host: 'box', user: null, port: null }, 70_000)).toThrow();
  });
});

describe('AgentSourceCollector', () => {
  const sources = () =>
    createAgentSources({
      config: EMPTY_AGENT_OVERVIEW_CONFIG,
      transport: new NodeHttpTransport(),
      t3Credentials: new MemoryCredentials<T3Credentials>(),
      hermesSession: new HermesSession(new MemoryCredentials<HermesCredentials>()),
    });

  it('reports sources without configuration', async () => {
    const collector = new AgentSourceCollector();
    const snapshots = await Promise.all(sources().map((source) => collector.collect(source)));
    expect(snapshots.map(({ source, status }) => [source, status])).toEqual([
      ['t3', 'notConfigured'],
      ['hermes', 'notConfigured'],
      ['paperclip', 'notConfigured'],
    ]);
  });

  it('keeps an unexpected error of one source to itself', async () => {
    const unexpected: unknown[] = [];
    const collector = new AgentSourceCollector({
      timeoutMs: 200,
      onUnexpected: (source) => unexpected.push(source),
    });
    const broken: AgentSource = {
      kind: 'hermes',
      read: () => Promise.reject(new TypeError('boom')),
    };
    const stuck: AgentSource = { kind: 't3', read: () => new Promise(() => undefined) };
    const healthy: AgentSource = {
      kind: 'paperclip',
      read: () => Promise.resolve({ runs: [], detail: null }),
    };
    const snapshots = await Promise.all(
      [stuck, broken, healthy].map((source) => collector.collect(source)),
    );
    expect(snapshots.map(({ status }) => status)).toEqual(['offline', 'offline', 'ok']);
    expect(JSON.stringify(snapshots)).not.toContain('boom');
    expect(unexpected).toEqual(['hermes']);
  });
});
