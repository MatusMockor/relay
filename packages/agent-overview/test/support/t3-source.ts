import { NodeHttpTransport, type T3Credentials } from '../../src';
import { T3AgentSource } from '../../src/t3/t3-agent-source';
import { MemoryCredentials } from './memory-credentials';
import { NOW, OLD, RECENT } from './reading';
import { T3Stub } from './t3-stub';

export const credentialsFor = (stub: T3Stub, patch: Partial<T3Credentials> = {}) =>
  new MemoryCredentials<T3Credentials>({
    mcpUrl: stub.mcpUrl,
    accessToken: stub.token,
    expiresAt: '2026-01-30T00:00:00.000Z',
    ...patch,
  });

export const t3SourceOf = (stub: T3Stub, credentials = credentialsFor(stub), now = () => NOW) =>
  new T3AgentSource({
    config: { mcpUrl: stub.mcpUrl, webUrl: 'https://t3.example.test/', machineName: 'Linux' },
    credentials,
    transport: new NodeHttpTransport(),
    now,
  });

export const thread = (title: string, status: string, patch = {}) => ({
  threadId: `mcp:launch:${title}`,
  projectId: 'project-1',
  title,
  status,
  updatedAt: RECENT,
  ...patch,
});

export const startT3Stub = async (): Promise<T3Stub> => {
  const stub = await new T3Stub().start();
  stub.environments.set('env-own', {
    label: 'own',
    status: 'reachable',
    threads: [
      thread('beží', 'running'),
      thread('čaká na agenta', 'waiting'),
      thread('čaká na mňa', 'waiting', { waitingForInput: true }),
      thread('spadlo', 'failed'),
      thread('hotové', 'completed'),
      thread('zrušené', 'cancelled'),
      thread('staré', 'completed', { updatedAt: OLD }),
      thread('odložené', 'completed', { settled: true }),
      thread('nečinné', 'idle'),
    ],
  });
  return stub;
};
