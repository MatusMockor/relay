import type { LaunchAgent, LaunchChoice, ModelReference } from '../contract';

export interface ModelWishes {
  remembered: LaunchChoice | null;
  defaultModel: ModelReference | null;
  lastUsed: LaunchChoice | null;
}

export interface ModelProposal {
  agent: LaunchAgent | null;
  replaced: ('agent' | 'model')[];
}

const modelOf = ({ instanceId, model }: LaunchChoice): ModelReference => ({
  instanceId,
  driverKind: null,
  model,
});

export const modelWishes = ({
  remembered,
  defaultModel,
  lastUsed,
}: ModelWishes): ModelReference[] =>
  [remembered && modelOf(remembered), defaultModel, lastUsed && modelOf(lastUsed)].filter(
    (wish) => wish !== null,
  );

export const matchModel = (
  agents: readonly LaunchAgent[],
  wanted: ModelReference,
): LaunchAgent | null => {
  const sameModel = agents.filter(({ model }) => model === wanted.model);
  return (
    sameModel.find(({ instanceId }) => instanceId === wanted.instanceId) ??
    sameModel.find(({ driverKind }) => driverKind === wanted.driverKind) ??
    null
  );
};

const matchProvider = (
  agents: readonly LaunchAgent[],
  wanted: ModelReference,
): LaunchAgent | null =>
  agents.find(({ instanceId }) => instanceId === wanted.instanceId) ??
  agents.find(({ driverKind }) => driverKind === wanted.driverKind) ??
  null;

const isSameProvider = (agent: LaunchAgent, wanted: ModelReference): boolean =>
  agent.instanceId === wanted.instanceId || agent.driverKind === wanted.driverKind;

export const proposeModel = (
  agents: readonly LaunchAgent[],
  wishes: readonly ModelReference[],
): ModelProposal => {
  const [first] = wishes;
  if (first === undefined) {
    return { agent: agents[0] ?? null, replaced: [] };
  }
  if (matchModel(agents, first) !== null) {
    return { agent: matchModel(agents, first), replaced: [] };
  }
  const nextWish = wishes.map((wish) => matchModel(agents, wish)).find((agent) => agent !== null);
  const agent = nextWish ?? matchProvider(agents, first) ?? agents[0] ?? null;
  const keepsProvider = agent !== null && isSameProvider(agent, first);
  return { agent, replaced: keepsProvider ? ['model'] : ['agent', 'model'] };
};

export const proposeModelOf = (
  agents: readonly LaunchAgent[],
  { instanceId }: Pick<LaunchAgent, 'instanceId'>,
  defaultModel: ModelReference | null,
): LaunchAgent | null => {
  const offered = agents.filter((agent) => agent.instanceId === instanceId);
  return (defaultModel && matchModel(offered, defaultModel)) ?? offered[0] ?? null;
};
