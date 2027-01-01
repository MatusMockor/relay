import type { AgentWorkProblem, AgentWorkSourceKind } from '@relay/shared';
import type { StatusMeta } from '../../agents/source-meta';
import { RUN_STATE, SOURCE_NAME, SOURCE_STATUS } from '../../agents/source-meta';
import type { WorkState } from './work-state';

export const isGone = (problem: AgentWorkProblem | null): boolean =>
  problem?.code === 'notFound' || problem?.code === 'notConfigured';

export const workStatus = ({ detail, problem }: WorkState): StatusMeta | null => {
  if (problem?.code === 'notFound') {
    return { tone: 'off', label: 'Nenájdené' };
  }
  if (problem !== null) {
    return SOURCE_STATUS[problem.code];
  }
  return detail === null ? null : RUN_STATE[detail.state];
};

const SIGN_IN_FROM: Readonly<Record<AgentWorkSourceKind, string>> = {
  hermes: 'do Hermesu',
  paperclip: 'do Paperclipu',
};

export const problemTitle = ({ code }: AgentWorkProblem, source: AgentWorkSourceKind): string => {
  const titles: Readonly<Record<AgentWorkProblem['code'], string>> = {
    offline: `${SOURCE_NAME[source]} je nedostupný`,
    signInRequired: `Treba sa znova prihlásiť ${SIGN_IN_FROM[source]}`,
    notFound: source === 'hermes' ? 'Rozhovor sa nenašiel' : 'Úloha sa nenašla',
    notConfigured: `${SOURCE_NAME[source]} nie je pripojený`,
  };
  return titles[code];
};
