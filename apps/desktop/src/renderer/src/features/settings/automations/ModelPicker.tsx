import { AI_EFFORT_LABELS, type AiModelCatalogEntries } from '@relay/shared';
import { type AnchorRect, cx, Icon, ProviderLogo } from '@relay/ui';
import { useState } from 'react';
import {
  inheritsSettings,
  isUnavailable,
  type ModelChoice,
} from '../../ai/model-choice/model-choice';
import {
  modelLabel,
  RUNNER_LABELS,
  SETTINGS_CHOICE_LABEL,
  UNAVAILABLE_LABEL,
} from '../../ai/model-choice/model-labels';
import { ModelPickerMenu } from './ModelPickerMenu';

export interface ModelPickerProps {
  readonly catalog: AiModelCatalogEntries;
  readonly value: ModelChoice;
  readonly onChange: (next: ModelChoice) => void;
  readonly onOpen?: () => void;
  readonly disabled?: boolean;
  readonly label?: string;
  readonly warning?: string | null;
  readonly settingsOption?: boolean;
}

export function ModelPicker({
  catalog,
  value,
  onChange,
  onOpen,
  disabled = false,
  label = 'Model AI',
  warning = null,
  settingsOption = false,
}: ModelPickerProps) {
  const [anchor, setAnchor] = useState<AnchorRect | null>(null);
  const inherits = settingsOption && inheritsSettings(value);
  const effort = value.effort === null ? 'Predvolené' : AI_EFFORT_LABELS[value.effort];
  const problem = warning ?? (isUnavailable(catalog, value) ? UNAVAILABLE_LABEL : null);
  const detail = problem ?? effort;
  const model = modelLabel(catalog, value);
  const summary = inherits
    ? SETTINGS_CHOICE_LABEL
    : [RUNNER_LABELS[value.runner], model, detail].join(', ');
  return (
    <>
      <button
        type="button"
        className="mpb"
        aria-haspopup="dialog"
        aria-expanded={anchor !== null}
        aria-label={`${label}: ${summary}`}
        disabled={disabled}
        onClick={(event) => {
          onOpen?.();
          setAnchor(event.currentTarget.getBoundingClientRect());
        }}
      >
        {inherits ? <Icon name="gear" size={14} /> : <ProviderLogo runner={value.runner} />}
        {inherits ? SETTINGS_CHOICE_LABEL : model}
        {inherits ? null : <span className={cx('ef', problem !== null && 'warn')}>· {detail}</span>}
        <Icon name="down" size={12} />
      </button>
      {anchor === null ? null : (
        <ModelPickerMenu
          anchor={anchor}
          catalog={catalog}
          value={value}
          onChange={onChange}
          settingsOption={settingsOption}
          onClose={() => {
            setAnchor(null);
          }}
        />
      )}
    </>
  );
}
