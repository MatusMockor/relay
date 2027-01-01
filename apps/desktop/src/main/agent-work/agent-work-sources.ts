import type {
  HermesSession,
  HermesWorkFactory,
  HttpTransport,
  PaperclipWorkFactory,
} from '@relay/agent-overview';
import {
  AGENT_WORK_SOURCES,
  type AgentOverviewConfig,
  type AgentWorkSourceKind,
} from '@relay/shared/domain';
import { sourceIdentityOf } from './source-mark';
import { type OpenedWorkSource, type WorkSourceRecipe, WorkSourceSlot } from './work-source-slot';

export interface AgentWorkFactories {
  readonly hermes: HermesWorkFactory;
  readonly paperclip: PaperclipWorkFactory;
}

export interface AgentWorkSourcesDeps {
  readonly config: { get(): Promise<AgentOverviewConfig> };
  readonly factories: AgentWorkFactories;
  readonly transport: HttpTransport;
  readonly hermesSession: HermesSession;
  readonly now: () => Date;
}

type Slots = { readonly [Kind in AgentWorkSourceKind]: WorkSourceSlot<Kind> };

export class AgentWorkSources {
  private readonly slots: Slots;

  constructor(private readonly deps: AgentWorkSourcesDeps) {
    this.slots = {
      hermes: new WorkSourceSlot(() => this.hermes()),
      paperclip: new WorkSourceSlot(() => this.paperclip()),
    };
  }

  open<Kind extends AgentWorkSourceKind>(kind: Kind): Promise<OpenedWorkSource<Kind>> {
    const slot: WorkSourceSlot<Kind> = this.slots[kind];
    return slot.open();
  }

  identity(kind: AgentWorkSourceKind): Promise<string | null> {
    return this.slots[kind].identity();
  }

  lifetime(kind: AgentWorkSourceKind): AbortSignal {
    return this.slots[kind].lifetime;
  }

  end(kind: AgentWorkSourceKind): void {
    this.slots[kind].end();
  }

  endAll(): void {
    AGENT_WORK_SOURCES.forEach((kind) => {
      this.end(kind);
    });
  }

  private async hermes(): Promise<WorkSourceRecipe<'hermes'> | null> {
    const { factories, transport, hermesSession: session, now } = this.deps;
    const { hermes: config } = await this.deps.config.get();
    if (config === null) {
      return null;
    }
    return {
      fingerprint: JSON.stringify(config),
      identity: sourceIdentityOf(config),
      create: (lifetime) => factories.hermes({ config, transport, session, lifetime, now }),
    };
  }

  private async paperclip(): Promise<WorkSourceRecipe<'paperclip'> | null> {
    const { factories, now } = this.deps;
    const { paperclip: config } = await this.deps.config.get();
    if (config === null) {
      return null;
    }
    return {
      fingerprint: JSON.stringify(config),
      identity: sourceIdentityOf(config.connection),
      create: (lifetime) => factories.paperclip({ config, lifetime, now }),
    };
  }
}
