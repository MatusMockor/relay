import { Segmented, type SegmentedOption } from '@relay/ui';
import { useRef } from 'react';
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
import { useKeptFocus } from './use-kept-focus';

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
  readonly onCancel: () => void;
}

export function LauncherForm({ model, withScope, onCancel }: LauncherFormProps) {
  const { draft, picker, phase, launching, earlier } = model;
  const unreadable = draft.isError && picker.machines.length === 0;
  const content = useRef<HTMLDivElement>(null);
  useKeptFocus(content);
  return (
    <div ref={content} className="lch-form">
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
          <PickerFields picker={picker} defaultModel={model.defaultModel} disabled={launching} />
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
          onCancel={onCancel}
        />
      ) : (
        <LauncherFooter
          rememberFor={draft.data?.rememberFor ?? null}
          another={model.mode === 'another'}
          launching={launching}
          disabled={!model.startable}
          onStart={model.start}
          onCancel={onCancel}
        />
      )}
    </div>
  );
}
