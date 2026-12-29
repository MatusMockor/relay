import { ForbiddenError } from '@relay/engine';
import type { DeviceSettingsStore } from '@relay/local-runtime';

const DISABLED_MESSAGE = 'Prehľad agentov je vypnutý.';

export class AgentOverviewGate {
  private period = new AbortController();
  private stopListening: (() => void) | null = null;

  constructor(private readonly settings: Pick<DeviceSettingsStore, 'get' | 'onChange'>) {}

  start(): void {
    this.stopListening = this.settings.onChange(({ features }) => {
      if (!features.agentOverview) {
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
    const { features } = await this.settings.get();
    if (!features.agentOverview) {
      throw new ForbiddenError(DISABLED_MESSAGE);
    }
  }

  private endPeriod(): void {
    this.period.abort();
    this.period = new AbortController();
  }
}
