import type { LaunchAgent, LaunchChoice, ModelReference } from '../contract';

export const modelOf = ({ instanceId, model }: LaunchChoice): ModelReference => ({
  instanceId,
  driverKind: null,
  model,
});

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

export const matchProvider = (
  agents: readonly LaunchAgent[],
  wanted: ModelReference,
): LaunchAgent | null =>
  agents.find(({ instanceId }) => instanceId === wanted.instanceId) ??
  agents.find(({ driverKind }) => driverKind === wanted.driverKind) ??
  null;
