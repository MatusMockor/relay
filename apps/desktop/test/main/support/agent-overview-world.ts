import { HermesStub, PaperclipStub, T3Stub } from '@relay/agent-overview/testing';
import {
  AGENT_SOURCE_KEYS,
  type AgentConfigChange,
  type AgentSignInInput,
  type SignInAgentSource,
  type SourceKey,
} from '@relay/shared/domain';
import { expect } from 'vitest';
import { HeldCipher } from './held-cipher';
import { type LocalRuntimeHarness, startLocalRuntime } from './local-runtime-harness';
import { createTempDir, type TempDir } from './temp-dir';

export const expectOk = <T>(result: { ok: true; data: T } | { ok: false; error: unknown }): T => {
  expect(result).toMatchObject({ ok: true });
  return (result as { ok: true; data: T }).data;
};

export class AgentOverviewWorld {
  private constructor(
    readonly dir: TempDir,
    readonly t3: T3Stub,
    readonly hermes: HermesStub,
    readonly paperclip: PaperclipStub,
    readonly cipher: HeldCipher,
    public harness: LocalRuntimeHarness,
  ) {}

  static async start(): Promise<AgentOverviewWorld> {
    const [dir, t3, hermes, paperclip] = await Promise.all([
      createTempDir(),
      new T3Stub().start(),
      new HermesStub().start(),
      new PaperclipStub().start(),
    ]);
    hermes.authorizationCode = 'auth-code-1';
    hermes.profiles.set('work', {});
    t3.environments.set('env-own', { label: 'own', status: 'reachable', threads: [] });
    const cipher = new HeldCipher();
    const harness = startLocalRuntime(dir, { cipher });
    await harness.runtime.start();
    return new AgentOverviewWorld(dir, t3, hermes, paperclip, cipher, harness);
  }

  get bridge() {
    return this.harness.bridge;
  }

  async restart(prepare: () => Promise<void> = () => Promise.resolve()): Promise<void> {
    await this.harness.close();
    await prepare();
    this.harness = startLocalRuntime(this.dir, { cipher: this.cipher });
    await this.harness.runtime.start();
  }

  async close(): Promise<void> {
    await this.harness.close();
    await Promise.all([this.t3.stop(), this.hermes.stop(), this.paperclip.stop()]);
    await this.dir.remove();
  }

  async turn(on: boolean): Promise<void> {
    await this.hide(on ? [] : [...AGENT_SOURCE_KEYS]);
  }

  async hide(hiddenSources: SourceKey[]): Promise<void> {
    expectOk(await this.bridge.invoke('settings.device.set', { hiddenSources }));
  }

  configChange(source: SignInAgentSource, variant = 'sample'): AgentConfigChange {
    if (source === 'hermes') {
      return { source, config: { baseUrl: this.hermes.url, signInProvider: variant } };
    }
    return {
      source,
      config: { mcpUrl: this.t3.mcpUrl, webUrl: 'https://t3.example.test', machineName: variant },
    };
  }

  async configure(change: AgentConfigChange) {
    return expectOk(await this.bridge.invoke('local.agents.configure', change));
  }

  signIn(source: SignInAgentSource) {
    const input: AgentSignInInput =
      source === 't3' ? { source, pairingCode: this.t3.pairingCode } : { source };
    return this.bridge.invoke('local.agents.signIn', input);
  }

  swapToken(source: SignInAgentSource, token: string): string {
    if (source === 't3') {
      const accepted = this.t3.token;
      this.t3.token = token;
      return accepted;
    }
    const accepted = this.hermes.accessToken;
    this.hermes.accessToken = token;
    return accepted;
  }

  async setup() {
    return expectOk(await this.bridge.invoke('local.agents.setup'));
  }

  async signInStatus(source: SignInAgentSource) {
    return (await this.setup()).signIn[source].status;
  }

  async statuses() {
    const overview = expectOk(await this.bridge.invoke('local.agents.refresh'));
    return Object.fromEntries(overview.map(({ source, status }) => [source, status]));
  }
}
