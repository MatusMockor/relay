import { providerSupports } from '../access/action-plan';
import type { LaunchAgent, LaunchMachine, MachineStatus } from '../contract';
import type { T3EnvironmentLink, T3Model, T3Provider } from '../ports';

const MACHINE_STATUS: Readonly<Record<T3EnvironmentLink['status'], MachineStatus>> = {
  reachable: 'online',
  unreachable: 'offline',
  expired: 'expired',
};

const VENDORS: ReadonlyMap<string, string> = new Map([
  ['codex', 'OpenAI'],
  ['claudeAgent', 'Anthropic'],
]);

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

const agentsOf = (provider: T3Provider): LaunchAgent[] => {
  const { driverKind, providerInstanceId } = provider;
  const name = provider.displayName ?? driverKind;
  return provider.models.toSorted(favoriteFirst).map(({ id, label }) => ({
    instanceId: providerInstanceId,
    driverKind,
    provider: name,
    vendor: VENDORS.get(driverKind) ?? null,
    model: id,
    modelName: label ?? id,
    label: `${name} - ${label ?? id}`,
  }));
};

export const isUsable = (provider: T3Provider): boolean =>
  providerSupports(provider, 'approval-required');

export const toLaunchAgents = (providers: T3Provider[]): LaunchAgent[] =>
  providers.filter(isUsable).flatMap(agentsOf);
