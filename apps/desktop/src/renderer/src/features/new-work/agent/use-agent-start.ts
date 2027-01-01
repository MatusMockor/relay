import type { AgentWorkRef, AgentWorkSourceKind } from '@relay/shared';
import { agentRunFolder, agentsFolder } from '../../../state/folders';
import { showFailure, showToast } from '../../../state/toast-store';
import type { AgentWorkClient } from '../../agent-work/agent-work-client';
import { useAgentOverviewQuery, useVisibleAgentClient } from '../../agents/use-agent-overview';
import { selectFolder } from '../../mail/navigation';
import { closeNewWork, isNewWorkOpen } from '../open-new-work';
import { rememberAgent, rememberChoice, rememberSourceKey } from '../state/last-choice';
import { newWork } from '../state/new-work-store';
import { checkAgentWork, runKeysOf } from './check-agent-work';
import { type AgentTarget, resendAgentWork, startAgentWork } from './start-agent-work';
import { WORK_COPY } from './work-copy';

const openRun = (ref: AgentWorkRef): void => {
  closeNewWork();
  selectFolder(agentRunFolder(ref));
};

export const openOverview = (source: AgentWorkSourceKind): void => {
  closeNewWork();
  selectFolder(agentsFolder(source));
};

const remember = (target: AgentTarget): void => {
  rememberChoice({ source: target.source });
  rememberSourceKey(target.source, target.sourceKey);
  if (target.source === 'hermes') {
    rememberChoice({ profile: target.profile });
    return;
  }
  rememberAgent(target.companyId, target.agentId);
};

const announceStarted = (ref: AgentWorkRef): void => {
  if (isNewWorkOpen()) {
    openRun(ref);
    return;
  }
  showToast(WORK_COPY[ref.source].started);
};

const announceProblem = (source: AgentWorkSourceKind): void => {
  if (isNewWorkOpen()) {
    return;
  }
  const { failed, uncertain } = WORK_COPY[source];
  const problem = newWork().phase.kind === 'uncertain' ? uncertain : failed;
  showFailure(`${problem} Text zostal v okne Nová práca.`);
};

export interface AgentStart {
  readonly start: (target: AgentTarget) => void;
  readonly check: () => void;
  readonly resend: () => void;
  readonly open: (ref: AgentWorkRef) => void;
}

export const useAgentStart = (client: AgentWorkClient, rereadSources: () => void): AgentStart => {
  const overviewClient = useVisibleAgentClient();
  const overview = useAgentOverviewQuery(overviewClient);
  const deps = {
    client,
    onStarted: announceStarted,
    onProblem: (source: AgentWorkSourceKind) => {
      announceProblem(source);
      rereadSources();
    },
  };
  return {
    start: (target) => {
      remember(target);
      const knownRuns = runKeysOf(overview.data ?? []);
      void startAgentWork(target, { now: new Date(), knownRuns }, deps);
    },
    check: () => {
      if (overviewClient !== null) {
        void checkAgentWork(overviewClient).then(rereadSources);
      }
    },
    resend: () => {
      void resendAgentWork(new Date(), deps);
    },
    open: openRun,
  };
};
