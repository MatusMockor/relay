import type { FilterOption } from '../../launcher/picker/filter-options';
import type { WorkAgentOption } from './use-agent-target';

const PAUSED = 'pozastavený';

const descriptionOf = ({ role, paused }: WorkAgentOption): string | null =>
  [role, paused ? PAUSED : null].filter((part) => part !== null && part !== '').join(' · ') || null;

export const agentOptions = (
  agents: readonly WorkAgentOption[],
  recent: readonly string[],
): readonly FilterOption[] => {
  const used = recent.flatMap((id) => agents.filter((agent) => agent.id === id));
  const others = agents.filter(({ id }) => !recent.includes(id));
  return [...used, ...others].map((agent) => ({
    value: agent.id,
    label: agent.name,
    description: descriptionOf(agent),
  }));
};
