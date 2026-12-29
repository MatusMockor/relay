import { type AiModelCatalogEntries, modelsOf } from '@relay/shared';
import type { ReactNode } from 'react';
import {
  chosenOption,
  isUnavailable,
  type ModelChoice,
  withSelection,
  withSettings,
} from '../../ai/model-choice/model-choice';
import {
  AUTOMATIC_CHOICE_LABEL,
  NO_MODELS_LABEL,
  SETTINGS_CHOICE_LABEL,
  UNAVAILABLE_LABEL,
} from '../../ai/model-choice/model-labels';

interface ModelRowProps {
  readonly checked: boolean;
  readonly note?: string;
  readonly onPick: () => void;
  readonly children: ReactNode;
}

function ModelRow({ checked, note, onPick, children }: ModelRowProps) {
  const mark = note ?? (checked ? '✓' : null);
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      className={checked ? 'pi on' : 'pi'}
      onClick={onPick}
    >
      {children}
      {mark === null ? null : <small>{mark}</small>}
    </button>
  );
}

export interface ModelOptionsProps {
  readonly catalog: AiModelCatalogEntries;
  readonly value: ModelChoice;
  readonly settingsOption: boolean;
  readonly inherits: boolean;
  readonly onChange: (next: ModelChoice) => void;
}

export function ModelOptions({
  catalog,
  value,
  settingsOption,
  inherits,
  onChange,
}: ModelOptionsProps) {
  const models = modelsOf(catalog, value.runner);
  const automatic = value.model === null;
  const active = automatic ? null : (chosenOption(catalog, value)?.id ?? null);
  const pick = (model: string | null) => {
    onChange(withSelection(catalog, value, value.runner, model));
  };
  return (
    <div role="radiogroup" aria-label="Model">
      <div className="grp">Model</div>
      <div className="mdlp-list">
        {settingsOption ? (
          <ModelRow
            checked={inherits}
            onPick={() => {
              onChange(withSettings(value));
            }}
          >
            {SETTINGS_CHOICE_LABEL}
          </ModelRow>
        ) : (
          <ModelRow
            checked={automatic}
            onPick={() => {
              pick(null);
            }}
          >
            {AUTOMATIC_CHOICE_LABEL}
          </ModelRow>
        )}
        {isUnavailable(catalog, value) ? (
          <ModelRow
            checked
            note={UNAVAILABLE_LABEL}
            onPick={() => {
              onChange(value);
            }}
          >
            {value.model}
          </ModelRow>
        ) : null}
        {models.map((option) => (
          <ModelRow
            key={option.id}
            checked={option.id === active}
            onPick={() => {
              pick(option.id);
            }}
          >
            {option.label}
          </ModelRow>
        ))}
        {models.length === 0 ? <p className="mdl-none">{NO_MODELS_LABEL}</p> : null}
      </div>
    </div>
  );
}
