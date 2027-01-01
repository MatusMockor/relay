import type {
  HermesSession,
  HermesWorkFactory,
  HttpTransport,
  PaperclipWorkFactory,
} from '@relay/agent-overview';
import type {
  AgentOverviewConfig,
  AgentWorkSourceKind,
  HermesAgentConfig,
  PaperclipAgentConfig,
} from '@relay/shared/domain';
import { type OpenedWorkSource, WorkSourceSlot } from './work-source-slot';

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

interface Slots {
  readonly hermes: WorkSourceSlot<'hermes', HermesAgentConfig>;
  readonly paperclip: WorkSourceSlot<'paperclip', PaperclipAgentConfig>;
}

export class AgentWorkSources {
  private readonly slots: Slots;

  constructor({ config, factories, transport, hermesSession, now }: AgentWorkSourcesDeps) {
    this.slots = {
      hermes: new WorkSourceSlot({
        config: async () => (await config.get()).hermes,
        create: (hermes, lifetime) =>
          factories.hermes({ config: hermes, transport, session: hermesSession, lifetime, now }),
      }),
      paperclip: new WorkSourceSlot({
        config: async () => (await config.get()).paperclip,
        create: (paperclip, lifetime) => factories.paperclip({ config: paperclip, lifetime, now }),
      }),
    };
  }

  hermes(): Promise<OpenedWorkSource<'hermes'>> {
    return this.slots.hermes.open();
  }

  paperclip(): Promise<OpenedWorkSource<'paperclip'>> {
    return this.slots.paperclip.open();
  }

  open(kind: AgentWorkSourceKind): Promise<OpenedWorkSource> {
    return kind === 'hermes' ? this.hermes() : this.paperclip();
  }

  end(kind: AgentWorkSourceKind): void {
    this.slots[kind].end();
  }
}
