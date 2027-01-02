import { readFile } from 'node:fs/promises';
import type { AgentWorkEvent, AgentWorkRef, SourceKey } from '@relay/shared/domain';
import { markKey, sourceIdentityOf } from '../../../src/main/agent-work/source-mark';
import { AttachmentLauncher } from '../../../src/main/files/attachment-launcher';
import { AttachmentTempFiles } from '../../../src/main/files/attachment-temp-files';
import type { FileViewer } from '../../../src/main/files/file-viewer';
import { expectOk } from './agent-overview-world';
import { type LocalRuntimeHarness, startLocalRuntime } from './local-runtime-harness';
import { stubHermesWork, stubPaperclipWork } from './stub-agent-work';
import { createTempDir, type TempDir } from './temp-dir';

class RecordingViewer implements FileViewer {
  readonly opened: { readonly path: string; readonly content: Buffer }[] = [];

  async open(path: string): Promise<void> {
    this.opened.push({ path, content: await readFile(path) });
  }

  quickLook(): Promise<void> {
    return Promise.resolve();
  }
}

export const UNREACHABLE = 'http://127.0.0.1:9';

export class AgentWorkWorld {
  readonly hermes = stubHermesWork();
  readonly paperclip = stubPaperclipWork();
  readonly viewer = new RecordingViewer();
  readonly harness: LocalRuntimeHarness;
  canProtectFiles = true;

  private constructor(private readonly dir: TempDir) {
    this.harness = startLocalRuntime(dir, {
      agentWork: { hermes: () => this.hermes, paperclip: () => this.paperclip },
      attachmentLauncher: new AttachmentLauncher(
        new AttachmentTempFiles(dir.file('opened')),
        this.viewer,
        { mark: () => Promise.resolve(this.canProtectFiles) },
      ),
    });
  }

  static async start(): Promise<AgentWorkWorld> {
    const world = new AgentWorkWorld(await createTempDir());
    await world.harness.runtime.start();
    await world.connect();
    return world;
  }

  get bridge() {
    return this.harness.bridge;
  }

  async close(): Promise<void> {
    await this.harness.close();
    await this.dir.remove();
  }

  async hide(hiddenSources: SourceKey[]): Promise<void> {
    expectOk(await this.bridge.invoke('settings.device.set', { hiddenSources }));
  }

  async disconnect(source: 'hermes' | 'paperclip'): Promise<void> {
    expectOk(await this.bridge.invoke('local.agents.configure', { source, config: null }));
  }

  sourceKey(source: 'hermes' | 'paperclip'): string {
    return sourceIdentityOf(
      source === 'hermes'
        ? { baseUrl: UNREACHABLE, signInProvider: 'sample' }
        : { kind: 'direct', baseUrl: UNREACHABLE },
    );
  }

  key(source: 'hermes' | 'paperclip', key: string): string {
    return markKey(this.sourceKey(source), key);
  }

  async move(source: 'hermes' | 'paperclip', baseUrl = 'http://127.0.0.1:10'): Promise<void> {
    const config =
      source === 'hermes'
        ? { source, config: { baseUrl, signInProvider: 'sample' } }
        : { source, config: { connection: { kind: 'direct' as const, baseUrl }, webUrl: null } };
    expectOk(await this.bridge.invoke('local.agents.configure', config));
  }

  watch(ref: AgentWorkRef) {
    const events: AgentWorkEvent[] = [];
    const ends: string[] = [];
    const leave = this.bridge.subscribe(
      'local.agentWork.watch',
      {
        onEvent: (event) => events.push(event),
        onEnd: () => ends.push('end'),
        onError: ({ message }) => ends.push(message),
      },
      ref,
    );
    return { events, ends, leave };
  }

  private async connect(): Promise<void> {
    await this.move('hermes', UNREACHABLE);
    await this.move('paperclip', UNREACHABLE);
  }
}
