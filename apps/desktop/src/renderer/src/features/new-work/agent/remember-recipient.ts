import {
  rememberAgent,
  rememberChoice,
  rememberSourceKey,
  useLastChoice,
} from '../state/last-choice';
import type { AgentTarget } from './start-agent-work';

const isRemembered = (target: AgentTarget): boolean => {
  const { profile, companyId, agents, sourceKeys } = useLastChoice.getState();
  if (sourceKeys[target.source] !== target.sourceKey) {
    return false;
  }
  return target.source === 'hermes'
    ? profile === target.profile
    : companyId === target.companyId && agents[target.companyId] === target.agentId;
};

export const rememberRecipient = (target: AgentTarget): void => {
  if (isRemembered(target)) {
    return;
  }
  rememberSourceKey(target.source, target.sourceKey);
  if (target.source === 'hermes') {
    rememberChoice({ profile: target.profile });
    return;
  }
  rememberAgent(target.companyId, target.agentId);
};
