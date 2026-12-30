import type { DiscordCheck } from '@relay/shared';
import type { IpcResult, IpcStreamHandlers, RelayBridge } from '@relay/shared/ipc';
import { AgentBridgeStub } from './agent-bridge';
import { DiscordLaunchBridgeStub } from './discord-launch-bridge';

const CHECKS = 'local.discordChecks.';
const LAUNCH = 'local.discordLaunch.';

export class DiscordHomeBridgeStub {
  readonly agents = new AgentBridgeStub();
  readonly launch = new DiscordLaunchBridgeStub();
  checks: readonly DiscordCheck[] = [];
  checksFailure: string | null = null;
  private readonly followers = new Set<IpcStreamHandlers<{ type: 'changed' }>>();

  readonly bridge: RelayBridge = {
    invoke: (channel, ...args) => {
      if (channel.startsWith(CHECKS)) {
        return Promise.resolve(this.listed() as IpcResult<never>);
      }
      return this.ownerOf(channel).invoke(channel, ...args);
    },
    subscribe: (channel, handlers, ...args) => {
      if (!channel.startsWith(CHECKS)) {
        return this.ownerOf(channel).subscribe(channel, handlers, ...args);
      }
      const listener = handlers as unknown as IpcStreamHandlers<{ type: 'changed' }>;
      this.followers.add(listener);
      return () => {
        this.followers.delete(listener);
      };
    },
  };

  get following(): number {
    return this.followers.size;
  }

  report(checks: readonly DiscordCheck[]): void {
    this.checks = checks;
    this.followers.forEach((listener) => {
      listener.onEvent({ type: 'changed' });
    });
  }

  private ownerOf(channel: string): RelayBridge {
    return channel.startsWith(LAUNCH) ? this.launch.bridge : this.agents.bridge;
  }

  private listed(): IpcResult<readonly DiscordCheck[]> {
    return this.checksFailure === null
      ? { ok: true, data: this.checks }
      : { ok: false, error: { code: 'internal', message: this.checksFailure } };
  }
}
