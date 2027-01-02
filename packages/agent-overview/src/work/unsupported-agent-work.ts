import type { AgentWorkSourceKind } from '@relay/shared/domain';
import { unsupportedWork } from './agent-work-error';
import type { AgentWorkSource } from './agent-work-source';

const refuse = (): Promise<never> => Promise.reject(unsupportedWork());

export const unsupportedAgentWork = <Kind extends AgentWorkSourceKind>(
  kind: Kind,
): AgentWorkSource<Kind> => ({
  kind,
  watch: refuse,
  earlier: refuse,
  document: refuse,
  file: refuse,
  reply: refuse,
  decide: refuse,
  stop: refuse,
  resumeAgent: refuse,
  retry: refuse,
  search: refuse,
  targets: refuse,
  start: refuse,
  resolveLink: refuse,
});
