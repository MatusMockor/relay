import {
  changeAction,
  changeAgent,
  changeFolder,
  changeModel,
  changeProject,
  type ChoiceProposal,
  type PickedChoice,
  type PickerField,
  proposeChoice,
  startingEnvironment,
} from '@relay/agent-launch/choice';
import type {
  LaunchAction,
  LaunchAgentOption,
  LauncherCatalog,
  LauncherFailure,
  LauncherModelReference,
  LaunchFolderOption,
  LaunchMachineCertainty,
  LaunchMachineOption,
  LaunchProjectOption,
} from '@relay/shared';
import { useState } from 'react';
import type { LauncherClient } from '../launcher-client';
import { carriedChoice, isMachineLost } from './choice';
import { useCatalog } from './use-catalog';
import { type OptionsLoader, useMachines } from './use-machines';
import { type ProjectList, useProjectList } from './use-project-list';
import { type Wishes, withFirstWish, withLastWish } from './wishes';

interface PickerBase {
  readonly environmentId: string | null;
  readonly previous: PickedChoice | null;
  readonly wishes: Wishes | null;
  readonly round: number;
}

interface EditedProposal {
  readonly version: string;
  readonly proposal: ChoiceProposal;
  readonly wishes: Wishes;
}

export interface Picker {
  readonly machines: readonly LaunchMachineOption[];
  readonly certainty: LaunchMachineCertainty | null;
  readonly environmentId: string | null;
  readonly catalog: LauncherCatalog | null;
  readonly choice: PickedChoice | null;
  readonly replaced: readonly PickerField[];
  readonly projects: ProjectList;
  readonly loading: boolean;
  readonly refreshing: boolean;
  readonly busy: boolean;
  readonly error: unknown;
  readonly failure: LauncherFailure | null;
  readonly chooseProject: (project: LaunchProjectOption) => void;
  readonly chooseFolder: (folder: LaunchFolderOption | null) => void;
  readonly chooseAgent: (agent: LaunchAgentOption) => void;
  readonly chooseModel: (agent: LaunchAgentOption) => void;
  readonly chooseAction: (action: LaunchAction) => void;
  readonly chooseMachine: (environmentId: string) => void;
  readonly refreshMachines: () => void;
  readonly reload: () => void;
}

const START: PickerBase = { environmentId: null, previous: null, wishes: null, round: 0 };

export const usePicker = (
  client: LauncherClient,
  openingId: number,
  loadOptions: OptionsLoader | null,
  defaultModel: LauncherModelReference | null,
): Picker => {
  const [base, setBase] = useState(START);
  const [edited, setEdited] = useState<EditedProposal | null>(null);
  const machines = useMachines(client, openingId, loadOptions);
  const { list, preferred } = machines;
  const lost = isMachineLost(list, base.environmentId);
  const environmentId =
    base.environmentId === null || lost ? startingEnvironment(list, preferred) : base.environmentId;
  const wanted = base.wishes ?? machines.wishes;
  const { round } = base;
  const catalogs = useCatalog(client, { openingId, environmentId, round, wanted });
  const { data: catalog, version } = catalogs;
  const proposed =
    catalog === null
      ? null
      : proposeChoice(catalog, { preferred, previous: base.previous, wishes: wanted });
  const current = edited?.version === version && catalog !== null ? edited : null;
  const proposal = current?.proposal ?? proposed;
  const wishes = current?.wishes ?? wanted;
  const keptWishes = current?.wishes ?? base.wishes;
  const previous = carriedChoice(proposal?.choice ?? null, base.previous);
  const replaced = proposal?.replaced ?? [];
  const edit = (
    change: (proposal: ChoiceProposal) => ChoiceProposal,
    nextWishes: (next: ChoiceProposal) => Wishes = () => wishes,
  ) => {
    if (proposal === null) {
      return;
    }
    const next = change(proposal);
    setEdited({ version, proposal: next, wishes: nextWishes(next) });
  };
  const wishPicked = ({ choice }: ChoiceProposal) => withFirstWish(wishes, choice.agent);
  const projects = useProjectList(client, environmentId, (loaded, picked) => {
    const kept =
      picked === null || previous === null
        ? previous
        : { ...previous, project: picked, folder: null, isFolderUnconfirmed: false };
    setBase({ environmentId, previous: kept, wishes, round });
    catalogs.storeProjects(loaded);
  });
  return {
    machines: list,
    certainty: machines.certainty,
    environmentId,
    catalog,
    choice: proposal?.choice ?? null,
    replaced: lost ? ['machine', ...replaced.filter((field) => field !== 'machine')] : replaced,
    projects,
    loading: machines.loading || catalogs.loading,
    refreshing: machines.refreshing,
    busy: machines.refreshing || projects.refreshing || projects.adding,
    error: machines.error ?? catalogs.error,
    failure: machines.failure ?? catalog?.failure ?? null,
    chooseProject: (project) => {
      projects.reset();
      edit((known) => changeProject(known, project));
    },
    chooseFolder: (folder) => {
      edit((known) => changeFolder(known, folder));
    },
    chooseAgent: (agent) => {
      edit((known) => changeAgent(known, catalog?.agents ?? [], agent, defaultModel), wishPicked);
    },
    chooseModel: (agent) => {
      edit((known) => changeModel(known, agent), wishPicked);
    },
    chooseAction: (action) => {
      edit((known) => changeAction(known, action));
    },
    chooseMachine: (next) => {
      projects.reset();
      const carried = withLastWish(wishes, previous?.agent ?? null);
      setBase({ environmentId: next, previous, wishes: carried, round: round + 1 });
    },
    refreshMachines: () => {
      edit((known) => known);
      setBase({ environmentId, previous, wishes: keptWishes, round });
      machines.refresh();
    },
    reload: () => {
      projects.reset();
      setBase({ environmentId, previous, wishes: keptWishes, round: round + 1 });
      machines.reload();
    },
  };
};
