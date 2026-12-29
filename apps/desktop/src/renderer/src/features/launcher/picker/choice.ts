import type { PickedChoice } from '@relay/agent-launch/choice';
import type { LaunchMachineOption } from '@relay/shared';

export const isMachineLost = (
  machines: readonly LaunchMachineOption[],
  wanted: string | null,
): boolean =>
  wanted !== null &&
  machines.length > 0 &&
  !machines.some(({ environmentId }) => environmentId === wanted);

export const carriedChoice = (
  current: PickedChoice | null,
  previous: PickedChoice | null,
): PickedChoice | null => {
  if (current === null || previous === null) {
    return current ?? previous;
  }
  const { project, folder, isFolderUnconfirmed } = current.project === null ? previous : current;
  return {
    environmentId: current.environmentId,
    project,
    folder,
    isFolderUnconfirmed,
    agent: current.agent ?? previous.agent,
    action: current.action ?? previous.action,
  };
};
