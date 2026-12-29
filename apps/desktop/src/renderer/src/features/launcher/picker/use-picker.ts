import type { LauncherCatalog, LaunchMachineOption } from '@relay/shared';
import { skipToken, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import type { LauncherClient } from '../launcher-client';
import { ONCE } from '../source/use-launcher-draft';
import {
  carriedChoice,
  type ChoiceProposal,
  type PickedChoice,
  type PickerField,
  proposeChoice,
  startingEnvironment,
  withField,
} from './choice';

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
  readonly environmentId: string | null;
  readonly catalog: LauncherCatalog | null;
  readonly proposal: ChoiceProposal | null;
  readonly loading: boolean;
  readonly error: unknown;
  readonly failure: LauncherCatalog['failure'];
  readonly choose: (field: Exclude<PickerField, 'machine'>, change: Partial<PickedChoice>) => void;
  readonly chooseMachine: (environmentId: string) => void;
  readonly reload: () => void;
}

export const usePicker = (
  client: LauncherClient,
  openingId: number,
  draftId: string | null,
): Picker => {
  const [base, setBase] = useState<PickerBase>({ environmentId: null, previous: null });
  const [edited, setEdited] = useState<EditedProposal | null>(null);
  const options = useQuery({
    ...ONCE,
    queryKey: ['launcher', 'options', openingId],
    queryFn: draftId === null ? skipToken : () => client.options(draftId),
  });
  const ready = options.data?.status === 'ready' ? options.data : null;
  const machines = ready?.machines ?? [];
  const preferred = ready?.preferred ?? null;
  const environmentId = base.environmentId ?? startingEnvironment(machines, preferred);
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
  return {
    machines,
    environmentId,
    catalog,
    proposal,
    loading: options.isFetching || catalogs.isFetching,
    error: options.error ?? catalogs.error,
    failure: options.data?.status === 'failed' ? options.data : (catalog?.failure ?? null),
    choose: (field, change) => {
      if (proposal === null) {
        return;
      }
      setEdited({ version, proposal: withField(proposal, field, change) });
    },
    chooseMachine: (next) => {
      setBase({ environmentId: next, previous });
    },
    reload: () => {
      setBase((current) => ({ ...current, previous }));
      void options.refetch();
      if (environmentId === null) {
        return;
      }
      void catalogs.refetch();
    },
  };
};
