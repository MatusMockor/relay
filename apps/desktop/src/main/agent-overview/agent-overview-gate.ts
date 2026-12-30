import { ForbiddenError } from '@relay/engine';
import type { DeviceSettingsStore } from '@relay/local-runtime';
import { isAgentOverviewEnabled } from '@relay/shared/domain';

const DISABLED_MESSAGE = 'Všetky zdroje agentov sú v Relay skryté.';

export class AgentOverviewGate {
  private period = new AbortController();
  private stopListening: (() => void) | null = null;

  constructor(private readonly settings: Pick<DeviceSettingsStore, 'get' | 'onChange'>) {}

  start(): void {
    this.stopListening = this.settings.onChange((settings) => {
      if (!isAgentOverviewEnabled(settings)) {
        this.endPeriod();
      }
    });
  }

  stop(): void {
    this.stopListening?.();
    this.endPeriod();
  }

  enabledPeriod(): AbortSignal {
    return this.period.signal;
  }

  async assertEnabled(): Promise<void> {
    if (!isAgentOverviewEnabled(await this.settings.get())) {
      throw new ForbiddenError(DISABLED_MESSAGE);
    }
  }

  private endPeriod(): void {
    this.period.abort();
    this.period = new AbortController();
  }
}
