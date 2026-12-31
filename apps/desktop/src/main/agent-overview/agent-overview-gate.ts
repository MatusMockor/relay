import { ForbiddenError } from '@relay/engine';
import type { DeviceSettingsStore } from '@relay/local-runtime';
import {
  AGENT_SOURCE_KEYS,
  type AgentSourceKind,
  isAgentOverviewEnabled,
  isSourceVisible,
} from '@relay/shared/domain';
import { RenewablePeriod } from './renewable-period';

const DISABLED_MESSAGE = 'Všetky zdroje agentov sú v Relay skryté.';
const HIDDEN_MESSAGE = 'Tento zdroj je v Relay skrytý.';

export class AgentOverviewGate {
  private readonly enabled = new RenewablePeriod();
  private readonly visible: Readonly<Record<AgentSourceKind, RenewablePeriod>> = {
    t3: new RenewablePeriod(),
    hermes: new RenewablePeriod(),
    paperclip: new RenewablePeriod(),
  };
  private stopListening: (() => void) | null = null;

  constructor(private readonly settings: Pick<DeviceSettingsStore, 'get' | 'onChange'>) {}

  start(): void {
    this.stopListening = this.settings.onChange((settings) => {
      this.endVisible((source) => !isSourceVisible(settings, source));
      if (!isAgentOverviewEnabled(settings)) {
        this.enabled.end();
      }
    });
  }

  stop(): void {
    this.stopListening?.();
    this.endVisible(() => true);
    this.enabled.end();
  }

  enabledPeriod(): AbortSignal {
    return this.enabled.signal;
  }

  visiblePeriod(source: AgentSourceKind): AbortSignal {
    return this.visible[source].signal;
  }

  async assertEnabled(): Promise<void> {
    if (!isAgentOverviewEnabled(await this.settings.get())) {
      throw new ForbiddenError(DISABLED_MESSAGE);
    }
  }

  async assertVisible(source: AgentSourceKind): Promise<void> {
    if (!isSourceVisible(await this.settings.get(), source)) {
      throw new ForbiddenError(HIDDEN_MESSAGE);
    }
  }

  private endVisible(isEnded: (source: AgentSourceKind) => boolean): void {
    AGENT_SOURCE_KEYS.filter(isEnded).forEach((source) => {
      this.visible[source].end();
    });
  }
}
