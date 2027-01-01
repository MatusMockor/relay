import { HermesSession, NodeHttpTransport } from '@relay/agent-overview';
import { NamespacedSecretStore } from '@relay/local-runtime';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createAgentCredentialStores } from '../../src/main/agent-overview/secret-store-agent-credentials';
import { AgentWorkAccess } from '../../src/main/agent-work/agent-work-access';
import { AgentWorkSources } from '../../src/main/agent-work/agent-work-sources';
import { WriteDispatch } from '../../src/main/agent-work/write-dispatch';
import { EncryptedFileSecretStore } from '../../src/main/secure/encrypted-file-secret-store';
import { AesTestCipher } from './support/aes-test-cipher';
import { AgentWorkModuleWorld, HERMES_SERVER } from './support/agent-work-module';
import { createTestLogger } from './support/memory-log-sink';

const OTHER_SERVER = { ...HERMES_SERVER, baseUrl: 'https://other.example.test' };

describe('sending a write while the source is being changed', () => {
  let world: AgentWorkModuleWorld;

  beforeEach(async () => {
    world = await AgentWorkModuleWorld.start();
  });

  afterEach(async () => {
    await world.close();
  });

  const createDispatch = () => {
    const secrets = new EncryptedFileSecretStore(
      world.dir.file('dispatch-secrets.json'),
      new AesTestCipher(),
    );
    const sources = new AgentWorkSources({
      config: world.config,
      factories: { hermes: () => world.hermes, paperclip: () => world.paperclip },
      transport: new NodeHttpTransport(),
      hermesSession: new HermesSession(
        createAgentCredentialStores(new NamespacedSecretStore(secrets, 'agent-overview')).hermes,
      ),
      now: () => world.time.now(),
    });
    return new WriteDispatch({
      access: new AgentWorkAccess(world.gate, sources),
      refreshOverview: () => undefined,
      logger: createTestLogger().logger,
      timeoutMs: 1_000,
    });
  };

  const sendFrom = (dispatch: WriteDispatch, identity: string, sent: string[]) =>
    dispatch.send({
      kind: 'hermes',
      identity,
      write: () => {
        sent.push(identity);
        return Promise.resolve('sent');
      },
      uncertain: () => 'uncertain',
    });

  it('sends nothing when the address changes between the act and the write', async () => {
    const dispatch = createDispatch();
    const sent: string[] = [];
    const identity = await dispatch.bind('hermes', null);
    await world.config.apply({ source: 'hermes', config: OTHER_SERVER });
    await expect(sendFrom(dispatch, identity, sent)).rejects.toMatchObject({ reason: 'changed' });
    expect(sent).toEqual([]);
  });

  it('keeps the identity of Paperclip when only its web address changes', async () => {
    const dispatch = createDispatch();
    const identity = await dispatch.bind('paperclip', null);
    const { paperclip } = await world.config.get();
    expect(paperclip).not.toBeNull();
    await world.config.apply({
      source: 'paperclip',
      config: paperclip && { ...paperclip, webUrl: 'https://web.example.test' },
    });
    expect(await dispatch.bind('paperclip', identity)).toBe(identity);
  });
});
