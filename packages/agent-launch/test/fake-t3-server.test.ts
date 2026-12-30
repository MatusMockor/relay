import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FakeT3Server } from './support';

let t3: FakeT3Server;

const post = (token: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(t3.mcpUrl, {
    method: 'POST',
    headers: {
      accept: 'application/json, text/event-stream',
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      'mcp-protocol-version': '2025-06-18',
      ...headers,
    },
    body: JSON.stringify(body),
  });

const openSession = async (token: string): Promise<string> => {
  const response = await post(token, { jsonrpc: '2.0', id: 0, method: 'initialize', params: {} });
  return response.headers.get('mcp-session-id') ?? '';
};

const callTool = async (token: string, name: string, args: Record<string, unknown>) => {
  const response = await post(
    token,
    { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } },
    { 'mcp-session-id': await openSession(token) },
  );
  return (await response.json()) as unknown;
};

beforeEach(async () => {
  t3 = await FakeT3Server.start();
});

afterEach(async () => {
  await t3.stop();
});

describe('FakeT3Server', () => {
  it('refuses a missing credential, a browser origin and an unknown MCP session', async () => {
    const token = t3.issueToken();
    const call = { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'x' } };

    expect((await post('wrong', call)).status).toBe(401);
    expect((await post(token, call, { origin: 'https://example.test' })).status).toBe(403);
    expect((await post(token, call, { 'mcp-session-id': 'gone' })).status).toBe(404);
  });

  it('rejects unknown arguments the way the real server does', async () => {
    const reply = await callTool(t3.issueToken(), 't3_project_list', { wrong: true });

    expect(reply).toMatchObject({ error: { code: -32602 } });
  });

  it('launches once per client request id and records the exact modes', async () => {
    const token = t3.issueToken();
    const launch = {
      title: 'Kontrola',
      projectId: 'project-1',
      message: 'text',
      modelSelection: { instanceId: 'agent-1', model: 'model-1' },
      runtimeMode: 'approval-required',
      interactionMode: 'default',
      workspaceStrategy: { type: 'root' },
      clientRequestId: 'key-1',
    };
    await callTool(token, 't3_thread_launch', launch);
    await callTool(token, 't3_thread_launch', launch);

    expect(t3.threads).toHaveLength(1);
    expect(t3.threads[0]).toMatchObject({
      runtimeMode: 'approval-required',
      interactionMode: 'default',
      clientRequestId: 'key-1',
    });
    expect(t3.callsTo('t3_thread_launch')).toHaveLength(2);
  });

  it('refuses a mode above the grant with the coded failure', async () => {
    const reply = await callTool(t3.issueToken('approval-required'), 't3_thread_launch', {
      title: 'Oprava',
      projectId: 'project-1',
      runtimeMode: 'auto-accept-edits',
    });

    expect(JSON.stringify(reply)).toContain('runtime_mode_escalation_denied');
    expect(t3.threads).toHaveLength(0);
  });
});
