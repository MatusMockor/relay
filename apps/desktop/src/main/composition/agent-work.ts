import {
  createHermesWork,
  createPaperclipWork,
  type HermesSession,
  type HttpTransport,
} from '@relay/agent-overview';
import type { Logger } from '@relay/engine';
import type { DeviceSettingsStore, Timers } from '@relay/local-runtime';
import {
  AGENT_WORK_SOURCES,
  type AgentWorkRef,
  type AgentOverview,
  type AgentSourceKind,
  type AgentWorkSourceKind,
  isSourceVisible,
} from '@relay/shared/domain';
import type { AgentConfigStore } from '../agent-overview/agent-config-store';
import type { AgentOverviewGate } from '../agent-overview/agent-overview-gate';
import { AgentWorkAccess } from '../agent-work/agent-work-access';
import type { AgentWorkHandlerDeps } from '../agent-work/agent-work-handlers';
import { AgentWorkReads } from '../agent-work/agent-work-reads';
import { type AgentWorkFactories, AgentWorkSources } from '../agent-work/agent-work-sources';
import { AgentWorkTargetReader } from '../agent-work/agent-work-targets';
import { AgentWorkWrites } from '../agent-work/agent-work-writes';
import { ListedRuns } from '../agent-work/listed-runs';
import { OpenRuns } from '../agent-work/open-runs';
import { WriteDispatch } from '../agent-work/write-dispatch';

export interface AgentWorkTimeouts {
  readonly read: number;
  readonly file: number;
  readonly write: number;
  readonly targets: number;
}

export interface AgentWorkInput {
  readonly config: AgentConfigStore;
  readonly gate: AgentOverviewGate;
  readonly deviceSettings: Pick<DeviceSettingsStore, 'onChange'>;
  readonly transport: HttpTransport;
  readonly hermesSession: HermesSession;
  readonly overview: {
    latest(): AgentOverview;
    refreshSource(source: AgentWorkSourceKind): Promise<void>;
  };
  readonly signInRefused: (source: AgentWorkSourceKind) => void;
  readonly timers: Timers;
  readonly now: () => Date;
  readonly logger: Logger;
  readonly factories?: AgentWorkFactories;
  readonly timeouts?: AgentWorkTimeouts;
}

export interface AgentWorkModule {
  readonly handlers: AgentWorkHandlerDeps;
  isOpen(ref: AgentWorkRef): boolean;
  start(): void;
  renew(source: AgentSourceKind): void;
  recheckSignIn(source: AgentSourceKind): void;
  close(): void;
}

const FACTORIES: AgentWorkFactories = { hermes: createHermesWork, paperclip: createPaperclipWork };

const TIMEOUTS: AgentWorkTimeouts = {
  read: 30_000,
  file: 120_000,
  write: 120_000,
  targets: 15_000,
};

export const createAgentWork = (input: AgentWorkInput): AgentWorkModule => {
  const { gate, overview, timers, now } = input;
  const logger = input.logger.child({ component: 'agent-work' });
  const sources = new AgentWorkSources({
    config: input.config,
    factories: input.factories ?? FACTORIES,
    transport: input.transport,
    hermesSession: input.hermesSession,
    now,
  });
  const access = new AgentWorkAccess(gate, sources, input.signInRefused);
  const listed = new ListedRuns({
    latest: () => overview.latest(),
    refresh: (source) => overview.refreshSource(source),
    timers,
  });
  const runs = new OpenRuns({ gate, access, timers, now, logger, listed });
  const timeouts = input.timeouts ?? TIMEOUTS;
  const targets = new AgentWorkTargetReader({ access, logger, timeoutMs: timeouts.targets });
  const dispatch = new WriteDispatch({
    access,
    refreshOverview: (source) => {
      void overview.refreshSource(source);
    },
    logger,
    timeoutMs: timeouts.write,
  });
  let stopListening = (): void => undefined;
  return {
    handlers: {
      runs,
      reads: new AgentWorkReads({
        access,
        timeoutMs: timeouts.read,
        fileTimeoutMs: timeouts.file,
      }),
      writes: new AgentWorkWrites({ dispatch, runs }),
      targets,
    },
    isOpen: (ref) => runs.isOpen(ref),
    start: () => {
      stopListening = input.deviceSettings.onChange((settings) => {
        AGENT_WORK_SOURCES.filter((source) => !isSourceVisible(settings, source)).forEach(
          (source) => {
            sources.end(source);
          },
        );
      });
    },
    renew: (source) => {
      if (source !== 't3') {
        sources.end(source);
      }
    },
    recheckSignIn: (source) => {
      if (source !== 't3') {
        runs.recheckSignIn(source);
      }
    },
    close: () => {
      stopListening();
      runs.stop();
      sources.endAll();
    },
  };
};
