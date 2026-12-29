import { providerSupports } from '../access/action-plan';
import type { LaunchAgent, LaunchMachine, MachineStatus } from '../contract';
import type { T3EnvironmentLink, T3Model, T3Provider } from '../ports';

const MACHINE_STATUS: Readonly<Record<T3EnvironmentLink['status'], MachineStatus>> = {
  reachable: 'online',
  unreachable: 'offline',
  expired: 'expired',
};

export const localMachine = (environmentId: string, label: string): LaunchMachine => ({
  environmentId,
  label,
  status: 'online',
  isLocal: true,
});

export const linkedMachine = (link: T3EnvironmentLink): LaunchMachine => ({
  environmentId: link.environmentId,
  label: link.label,
  status: MACHINE_STATUS[link.status],
  isLocal: false,
});

const favoriteFirst = (left: T3Model, right: T3Model): number =>
  Number(right.favorite ?? false) - Number(left.favorite ?? false);

const agentsOf = (provider: T3Provider): LaunchAgent[] =>
  provider.models.toSorted(favoriteFirst).map((model) => ({
    instanceId: provider.providerInstanceId,
    model: model.id,
    label: `${provider.displayName ?? provider.driverKind} - ${model.label ?? model.id}`,
  }));

export const toLaunchAgents = (providers: T3Provider[]): LaunchAgent[] =>
  providers.filter((provider) => providerSupports(provider, 'approval-required')).flatMap(agentsOf);
