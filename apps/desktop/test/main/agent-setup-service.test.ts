import {
  HermesSession,
  type HttpCall,
  type HttpReply,
  type HttpTransport,
  NodeHttpTransport,
  T3SignIn,
} from '@relay/agent-overview';
import { T3Stub } from '@relay/agent-overview/testing';
import { DeviceSettingsStore, NamespacedSecretStore, systemClock } from '@relay/local-runtime';
import { DeviceSettingsSchema } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  AgentConfigStore,
  StoredAgentOverviewConfigSchema,
} from '../../src/main/agent-overview/agent-config-store';
import { AgentOverviewGate } from '../../src/main/agent-overview/agent-overview-gate';
import { AgentSetupService } from '../../src/main/agent-overview/agent-setup-service';
import { AgentSignInFlights } from '../../src/main/agent-overview/agent-sign-in-flights';
import { HermesSignIn } from '../../src/main/agent-overview/hermes-sign-in';
import { createAgentCredentialStores } from '../../src/main/agent-overview/secret-store-agent-credentials';
import { EncryptedFileSecretStore } from '../../src/main/secure/encrypted-file-secret-store';
import { JsonFile } from '../../src/main/storage/json-file';
import { AesTestCipher } from './support/aes-test-cipher';
import { StubBrowser } from './support/stub-google';
import { createTempDir, type TempDir } from './support/temp-dir';

class ObservedTransport implements HttpTransport {
  private readonly inner = new NodeHttpTransport();
  onTokenIssued: () => void = () => undefined;

  async send(call: HttpCall): Promise<HttpReply> {
    const reply = await this.inner.send(call);
    if (call.url.pathname.endsWith('/token')) {
      this.onTokenIssued();
    }
    return reply;
  }
}

describe('AgentSetupService', () => {
  let dir: TempDir;
  let t3: T3Stub;

  beforeEach(async () => {
    dir = await createTempDir();
    t3 = await new T3Stub().start();
  });

  afterEach(async () => {
    await t3.stop();
    await dir.remove();
  });

  it('gives back a T3 Code token that arrived after signing out', async () => {
    const settings = new DeviceSettingsStore(
      new JsonFile(dir.file('device-settings.json'), DeviceSettingsSchema),
    );
    await settings.update({ features: { agentOverview: true } });
    const credentials = createAgentCredentialStores(
      new NamespacedSecretStore(
        new EncryptedFileSecretStore(dir.file('secrets.json'), new AesTestCipher()),
        'agent-overview',
      ),
    );
    const transport = new ObservedTransport();
    const service = new AgentSetupService({
      config: new AgentConfigStore(
        new JsonFile(dir.file('agent-overview.json'), StoredAgentOverviewConfigSchema),
      ),
      credentials,
      overview: { reload: () => Promise.resolve(), latest: () => [] },
      gate: new AgentOverviewGate(settings),
      t3SignIn: new T3SignIn(transport),
      hermesSignIn: new HermesSignIn(transport, new StubBrowser('ignore')),
      hermesSession: new HermesSession(credentials.hermes),
      flights: new AgentSignInFlights(),
      clock: systemClock,
    });
    await service.configure({
      source: 't3',
      config: { mcpUrl: t3.mcpUrl, webUrl: 'https://t3.example.test', machineName: null },
    });
    let signedOut: Promise<unknown> = Promise.resolve();
    transport.onTokenIssued = () => {
      signedOut = service.signOut('t3');
    };

    await expect(
      service.signIn({ source: 't3', pairingCode: t3.pairingCode }),
    ).rejects.toMatchObject({ message: 'Prihlásenie bolo zrušené.' });
    await signedOut;

    expect(await credentials.t3.get()).toBeNull();
    expect(t3.oauthCalls.at(-1)).toBe('revoke');
  });
});
