import type {
  LauncherCatalog,
  LauncherFailure,
  LaunchMachineCertainty,
  LaunchMachineOption,
} from '@relay/shared';
import { skipToken, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import type { LauncherClient } from '../launcher-client';
import { ONCE } from '../source/use-launcher-draft';
import {
  carriedChoice,
  type ChoiceProposal,
  isMachineLost,
  type PickedChoice,
  type PickerField,
  proposeChoice,
  startingEnvironment,
  withField,
} from './choice';
import { useMachines } from './use-machines';

interface PickerBase {
  readonly environmentId: string | null;
  readonly previous: PickedChoice | null;
}

interface EditedProposal {
  readonly version: string;
  readonly proposal: ChoiceProposal;
}

export interface Picker {
  readonly machines: readonly LaunchMachineOption[];
  readonly certainty: LaunchMachineCertainty | null;
  readonly environmentId: string | null;
  readonly catalog: LauncherCatalog | null;
  readonly proposal: ChoiceProposal | null;
  readonly replaced: readonly PickerField[];
  readonly loading: boolean;
  readonly refreshing: boolean;
  readonly error: unknown;
  readonly failure: LauncherFailure | null;
  readonly choose: (field: Exclude<PickerField, 'machine'>, change: Partial<PickedChoice>) => void;
  readonly chooseMachine: (environmentId: string) => void;
  readonly refreshMachines: () => void;
  readonly reload: () => void;
}

export const usePicker = (
  client: LauncherClient,
  openingId: number,
  draftId: string | null,
): Picker => {
  const [base, setBase] = useState<PickerBase>({ environmentId: null, previous: null });
  const [edited, setEdited] = useState<EditedProposal | null>(null);
  const machines = useMachines(client, openingId, draftId);
  const { list, preferred } = machines;
  const lost = isMachineLost(list, base.environmentId);
  const environmentId =
    base.environmentId === null || lost ? startingEnvironment(list, preferred) : base.environmentId;
  const catalogs = useQuery({
    ...ONCE,
    queryKey: ['launcher', 'catalog', openingId, environmentId],
    queryFn: environmentId === null ? skipToken : () => client.catalog(environmentId),
  });
  const catalog = catalogs.isFetching ? null : (catalogs.data ?? null);
  const version = `${environmentId ?? ''}:${String(catalogs.dataUpdatedAt)}`;
  const proposed = catalog === null ? null : proposeChoice(catalog, preferred, base.previous);
  const proposal = edited?.version === version && catalog !== null ? edited.proposal : proposed;
  const previous = carriedChoice(proposal?.choice ?? null, base.previous);
  const replaced = proposal?.replaced ?? [];
  return {
    machines: list,
    certainty: machines.certainty,
    environmentId,
    catalog,
    proposal,
    replaced: lost ? ['machine', ...replaced.filter((field) => field !== 'machine')] : replaced,
    loading: machines.loading || catalogs.isFetching,
    refreshing: machines.refreshing,
    error: machines.error ?? catalogs.error,
    failure: machines.failure ?? catalog?.failure ?? null,
    choose: (field, change) => {
      if (proposal === null) {
        return;
      }
      setEdited({ version, proposal: withField(proposal, field, change) });
    },
    chooseMachine: (next) => {
      setBase({ environmentId: next, previous });
    },
    refreshMachines: () => {
      if (proposal !== null) {
        setEdited({ version, proposal });
      }
      setBase({ environmentId, previous });
      machines.refresh();
    },
    reload: () => {
      setBase({ environmentId, previous });
      machines.reload();
      if (environmentId === null) {
        return;
      }
      void catalogs.refetch();
    },
  };
};
