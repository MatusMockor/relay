import { AgentSourceError, type AgentWorkSource } from '@relay/agent-overview';
import type { AgentWorkSourceKind } from '@relay/shared/domain';

export interface OpenedWorkSource<Kind extends AgentWorkSourceKind = AgentWorkSourceKind> {
  readonly source: AgentWorkSource<Kind>;
  readonly lifetime: AbortSignal;
}

interface Current<Kind extends AgentWorkSourceKind> {
  readonly opened: OpenedWorkSource<Kind>;
  readonly fingerprint: string;
  readonly controller: AbortController;
}

export interface WorkSourceSlotDeps<Kind extends AgentWorkSourceKind, Config> {
  readonly config: () => Promise<Config | null>;
  readonly create: (config: Config, lifetime: AbortSignal) => AgentWorkSource<Kind>;
}

export class WorkSourceSlot<Kind extends AgentWorkSourceKind, Config> {
  private current: Current<Kind> | null = null;

  constructor(private readonly deps: WorkSourceSlotDeps<Kind, Config>) {}

  async open(): Promise<OpenedWorkSource<Kind>> {
    const config = await this.deps.config();
    if (config === null) {
      this.end();
      throw new AgentSourceError('notConfigured', 'Zdroj nie je nastavený.');
    }
    const fingerprint = JSON.stringify(config);
    if (this.current?.fingerprint === fingerprint) {
      return this.current.opened;
    }
    this.end();
    const controller = new AbortController();
    const opened = {
      source: this.deps.create(config, controller.signal),
      lifetime: controller.signal,
    };
    this.current = { opened, fingerprint, controller };
    return opened;
  }

  end(): void {
    const ended = this.current;
    this.current = null;
    ended?.controller.abort();
  }
}
