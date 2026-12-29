import { Segmented, type SegmentedOption } from '@relay/ui';
import { errorText } from './launcher-labels';
import { EarlierNotice } from './EarlierNotice';
import { LauncherFooter } from './LauncherFooter';
import { LauncherPreview } from './LauncherPreview';
import { LauncherProblem } from './LauncherProblem';
import { UnsettledFooter } from './UnsettledFooter';
import { PickerFields } from './picker/PickerFields';
import { MachineNotice, PickerNotice } from './picker/PickerNotices';
import type { LaunchScope } from './source/launch-scope';
import type { LauncherDialogModel } from './use-launcher-dialog';

const SCOPES: readonly SegmentedOption<LaunchScope>[] = [
  { value: 'message', label: 'Iba táto správa' },
  { value: 'thread', label: 'Celé vlákno' },
];

function Source({ draft }: Pick<LauncherDialogModel, 'draft'>) {
  if (draft.data !== undefined) {
    return <LauncherPreview draft={draft.data} />;
  }
  if (draft.error === null || draft.isFetching) {
    return (
      <p className="lch-lead" role="status">
        Načítavam text správy…
      </p>
    );
  }
  return (
    <LauncherProblem
      text={`Text správy sa nepodarilo načítať. ${errorText(draft.error)}`}
      reason={null}
      onRetry={() => {
        void draft.refetch();
      }}
    />
  );
}

export interface LauncherFormProps {
  readonly model: LauncherDialogModel;
  readonly withScope: boolean;
}

export function LauncherForm({ model, withScope }: LauncherFormProps) {
  const { draft, picker, phase, launching, earlier } = model;
  const unreadable = draft.isError && picker.machines.length === 0;
  return (
    <>
      {withScope ? (
        <Segmented
          label="Čo poslať agentovi"
          options={SCOPES}
          value={model.scope}
          disabled={launching}
          onChange={model.changeScope}
        />
      ) : null}
      <Source draft={draft} />
      {unreadable ? null : (
        <>
          <PickerFields picker={picker} disabled={launching} />
          <MachineNotice picker={picker} disabled={launching} />
          <PickerNotice picker={picker} />
        </>
      )}
      <EarlierNotice earlier={earlier} />
      {phase.name === 'failed' ? (
        <LauncherProblem text={phase.text} reason={phase.reason} onRetry={null} />
      ) : null}
      {model.mode === 'unsettled' ? (
        <UnsettledFooter
          launching={launching}
          checking={earlier.checking}
          disabled={!model.startable}
          onVerify={model.verify}
          onStartAnyway={model.startAnyway}
        />
      ) : (
        <LauncherFooter
          rememberFor={draft.data?.rememberFor ?? null}
          another={model.mode === 'another'}
          launching={launching}
          disabled={!model.startable}
          onStart={model.start}
        />
      )}
    </>
  );
}
