import { PassThrough } from 'node:stream';
import { runRelayMailMcp } from '@relay/mcp-mail';
import type { AiMailToolsEndpoint } from '@relay/engine';
import { expect } from 'vitest';
import { z } from 'zod';

const AnswerSchema = z.object({ id: z.number(), result: z.unknown() });
const ToolsSchema = z.object({ tools: z.array(z.object({ name: z.string() })) });
const CallSchema = z.object({
  isError: z.boolean().optional(),
  content: z.array(z.object({ text: z.string() })),
});

export interface McpSession {
  tools(): Promise<string[]>;
  call(name: string, args: Record<string, unknown>): Promise<unknown>;
  close(): Promise<void>;
}

export const openMcpSession = async (endpoint: AiMailToolsEndpoint): Promise<McpSession> => {
  expect(endpoint.transport).toBe('stdio');
  const args = endpoint.args;
  const stdin = new PassThrough();
  const stdout = new PassThrough();
  const running = await runRelayMailMcp({
    argv: args.slice(args.indexOf('--socket')),
    env: endpoint.env ?? {},
    stdin,
    stdout,
  });
  const waiting = new Map<number, (result: unknown) => void>();
  let buffered = '';
  stdout.on('data', (chunk: Buffer) => {
    const lines = `${buffered}${chunk.toString('utf8')}`.split('\n');
    buffered = lines.pop() ?? '';
    lines.forEach((line) => {
      const { id, result } = AnswerSchema.parse(JSON.parse(line));
      waiting.get(id)?.(result);
    });
  });
  let sequence = 0;
  const send = (message: object) => stdin.write(`${JSON.stringify(message)}\n`);
  const request = (method: string, params: object): Promise<unknown> => {
    sequence += 1;
    const id = sequence;
    return new Promise((resolve) => {
      waiting.set(id, resolve);
      send({ jsonrpc: '2.0', id, method, params });
    });
  };
  await request('initialize', {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'relay-test', version: '1.0.0' },
  });
  send({ jsonrpc: '2.0', method: 'notifications/initialized' });
  return {
    tools: async () =>
      ToolsSchema.parse(await request('tools/list', {})).tools.map(({ name }) => name),
    call: async (name, input) => {
      const { isError, content } = CallSchema.parse(
        await request('tools/call', { name, arguments: input }),
      );
      expect(isError ?? false, `${name}: ${content[0]?.text ?? ''}`).toBe(false);
      return JSON.parse(content[0]?.text ?? 'null') as unknown;
    },
    close: () => running.close(),
  };
};
