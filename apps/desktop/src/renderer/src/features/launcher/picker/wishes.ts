import { modelKeyOf } from '@relay/agent-launch/choice';
import {
  type LaunchAgentOption,
  type LauncherModelReference,
  MAX_WANTED_MODELS,
} from '@relay/shared';

export type Wishes = readonly LauncherModelReference[];

const referenceOf = ({
  instanceId,
  driverKind,
  model,
}: LauncherModelReference): LauncherModelReference => ({ instanceId, driverKind, model });

const distinct = (wishes: Wishes): Wishes => {
  const keys = wishes.map(modelKeyOf);
  return wishes
    .filter((wish, index) => keys.indexOf(modelKeyOf(wish)) === index)
    .slice(0, MAX_WANTED_MODELS);
};

export const withFirstWish = (wishes: Wishes, agent: LaunchAgentOption | null): Wishes =>
  agent === null ? wishes : distinct([referenceOf(agent), ...wishes]);

export const withLastWish = (wishes: Wishes, agent: LaunchAgentOption | null): Wishes =>
  agent === null ? wishes : distinct([...wishes, referenceOf(agent)]);
