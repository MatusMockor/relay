import { Button } from '@relay/ui';
import { DEFAULT_NOT_SAVED } from './default-model-labels';
import type { DefaultModel } from './use-default-model';

export interface DefaultModelNoteProps {
  readonly defaultModel: DefaultModel;
  readonly isDefault: boolean;
  readonly disabled: boolean;
  readonly onSave: () => void;
}

export function DefaultModelNote({
  defaultModel,
  isDefault,
  disabled,
  onSave,
}: DefaultModelNoteProps) {
  if (isDefault || !defaultModel.loaded) {
    return null;
  }
  return (
    <div className="lch-sub">
      {defaultModel.unsaved ? <p role="alert">{DEFAULT_NOT_SAVED}</p> : null}
      <Button variant="ghost" disabled={disabled || defaultModel.saving} onClick={onSave}>
        Nastaviť model ako predvolený
      </Button>
    </div>
  );
}
