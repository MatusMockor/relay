import type { DefaultModel } from '../default-model/use-default-model';
import { PickerFields } from '../picker/PickerFields';
import { MachineNotice, PickerNotice } from '../picker/PickerNotices';
import type { Picker } from '../picker/use-picker';
import { choiceSummary } from './choice-summary';
import { ChoiceSummary } from './ChoiceSummary';
import { useOpenFields } from './use-open-fields';

export interface LauncherChoiceProps {
  readonly picker: Picker;
  readonly defaultModel: DefaultModel;
  readonly disabled: boolean;
}

function Choice({ picker, defaultModel, disabled }: LauncherChoiceProps) {
  const { fields, open, change } = useOpenFields(picker);
  if (open) {
    return (
      <div ref={fields}>
        <PickerFields picker={picker} defaultModel={defaultModel} disabled={disabled} />
      </div>
    );
  }
  if (picker.choice === null) {
    return (
      <p className="lch-lead" role="status">
        Načítavam projekty, agentov a modely z T3 Code…
      </p>
    );
  }
  return (
    <ChoiceSummary
      lines={choiceSummary(picker.choice, picker.machines)}
      disabled={disabled}
      onChange={change}
    />
  );
}

export function LauncherChoice(props: LauncherChoiceProps) {
  const { picker, disabled } = props;
  return (
    <>
      <Choice {...props} />
      <MachineNotice picker={picker} disabled={disabled} />
      <PickerNotice picker={picker} />
    </>
  );
}
