import { Segmented, type SegmentedOption } from '@relay/ui';
import { errorText, loadFailureText, replacedText } from './launcher-labels';
import { LauncherFooter } from './LauncherFooter';
import { LauncherPreview } from './LauncherPreview';
import { LauncherProblem } from './LauncherProblem';
import { PickerFields } from './picker/PickerFields';
import type { Picker } from './picker/use-picker';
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

function PickerNotice({ picker }: { readonly picker: Picker }) {
  if (picker.loading) {
    return null;
  }
  if (picker.failure !== null) {
    return (
      <LauncherProblem
        text={loadFailureText(picker.failure)}
        reason={picker.failure.reason}
        onRetry={picker.reload}
      />
    );
  }
  if (picker.error !== null) {
    return <LauncherProblem text={errorText(picker.error)} reason={null} onRetry={picker.reload} />;
  }
  const replaced = replacedText(picker.proposal?.replaced ?? []);
  return replaced === null ? null : (
    <p className="lch-note" role="status">
      {replaced}
    </p>
  );
}

export interface LauncherFormProps {
  readonly model: LauncherDialogModel;
  readonly withScope: boolean;
}

export function LauncherForm({ model, withScope }: LauncherFormProps) {
  const { draft, picker, phase, launching, locked } = model;
  const busy = launching || locked;
  const unreadable = draft.isError && picker.machines.length === 0;
  return (
    <>
      {withScope ? (
        <Segmented
          label="Čo poslať agentovi"
          options={SCOPES}
          value={model.scope}
          disabled={busy}
          onChange={model.changeScope}
        />
      ) : null}
      <Source draft={draft} />
      {unreadable ? null : (
        <>
          <PickerFields picker={picker} disabled={busy} />
          <PickerNotice picker={picker} />
        </>
      )}
      {phase.name === 'failed' ? (
        <LauncherProblem text={phase.text} reason={phase.reason} onRetry={null} />
      ) : null}
      <LauncherFooter
        rememberFor={draft.data?.rememberFor ?? null}
        locked={locked}
        launching={launching}
        disabled={!model.startable}
        onStart={model.start}
        onVerify={model.verify}
      />
    </>
  );
}
