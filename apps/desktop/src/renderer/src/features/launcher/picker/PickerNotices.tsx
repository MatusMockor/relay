import { MACHINE_WARNINGS, replacedText } from '@relay/agent-launch/choice';
import { Button } from '@relay/ui';
import { errorText, loadFailureText } from '../launcher-labels';
import { LauncherProblem } from '../LauncherProblem';
import type { Picker } from './use-picker';

export interface MachineNoticeProps {
  readonly picker: Picker;
  readonly disabled: boolean;
}

export function MachineNotice({ picker, disabled }: MachineNoticeProps) {
  const warning = picker.certainty === null ? null : MACHINE_WARNINGS[picker.certainty];
  if (warning === null) {
    return null;
  }
  return (
    <div className="lch-notice" role="status">
      <p>{warning}</p>
      <Button disabled={disabled || picker.busy} onClick={picker.refreshMachines}>
        {picker.refreshing ? 'Obnovujem…' : 'Obnoviť zoznam'}
      </Button>
    </div>
  );
}

export function PickerNotice({ picker }: { readonly picker: Picker }) {
  if (picker.loading) {
    return null;
  }
  if (picker.failure !== null) {
    return (
      <LauncherProblem
        text={loadFailureText(picker.failure)}
        reason={picker.failure.reason}
        onRetry={picker.reload}
        retryDisabled={picker.busy}
      />
    );
  }
  if (picker.error !== null) {
    return (
      <LauncherProblem
        text={errorText(picker.error)}
        reason={null}
        onRetry={picker.reload}
        retryDisabled={picker.busy}
      />
    );
  }
  const replaced = replacedText(picker.replaced);
  return replaced === null ? null : (
    <p className="lch-note" role="status">
      {replaced}
    </p>
  );
}
