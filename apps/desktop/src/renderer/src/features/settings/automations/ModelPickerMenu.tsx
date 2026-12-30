import { AI_EFFORT_LABELS, type AiModelCatalogEntries, type AiRunnerKind } from '@relay/shared';
import { type AnchorRect, Popover, ProviderLogo } from '@relay/ui';
import {
  choiceEfforts,
  explicitModel,
  inheritsSettings,
  type ModelChoice,
  RUNNERS,
  withEffort,
  withRunner,
  withSelection,
} from '../../ai/model-choice/model-choice';
import { RUNNER_LABELS } from '../../ai/model-choice/model-labels';
import { ModelOptions } from './ModelOptions';

export interface ModelPickerMenuProps {
  readonly anchor: AnchorRect;
  readonly catalog: AiModelCatalogEntries;
  readonly value: ModelChoice;
  readonly onChange: (next: ModelChoice) => void;
  readonly onClose: () => void;
  readonly settingsOption?: boolean;
}

export function ModelPickerMenu({
  anchor,
  catalog,
  value,
  onChange,
  onClose,
  settingsOption = false,
}: ModelPickerMenuProps) {
  const inherits = settingsOption && inheritsSettings(value);
  const efforts = inherits ? [] : choiceEfforts(catalog, value);
  const pickRunner = (runner: AiRunnerKind) => {
    if (settingsOption && (inherits || runner !== value.runner)) {
      onChange(withSelection(catalog, value, runner, explicitModel(catalog, runner)));
      return;
    }
    onChange(withRunner(catalog, value, runner));
  };
  return (
    <Popover
      anchor={anchor}
      align="right"
      label="Model AI"
      className="mdlp"
      width={300}
      onClose={onClose}
    >
      <div className="seg" role="radiogroup" aria-label="Poskytovateľ">
        {RUNNERS.map((runner) => (
          <button
            key={runner}
            type="button"
            role="radio"
            aria-checked={!inherits && runner === value.runner}
            className={!inherits && runner === value.runner ? 'on' : undefined}
            disabled={settingsOption && explicitModel(catalog, runner) === null}
            onClick={() => {
              pickRunner(runner);
            }}
          >
            <ProviderLogo runner={runner} size={14} />
            {RUNNER_LABELS[runner]}
          </button>
        ))}
      </div>
      <ModelOptions
        catalog={catalog}
        value={value}
        settingsOption={settingsOption}
        inherits={inherits}
        onChange={onChange}
      />
      {efforts.length === 0 ? null : (
        <>
          <div className="sepl" />
          <div className="grp">Reasoning</div>
          <div className="effs" role="radiogroup" aria-label="Reasoning">
            {efforts.map((effort) => (
              <button
                key={effort}
                type="button"
                role="radio"
                aria-checked={effort === value.effort}
                className={effort === value.effort ? 'on' : undefined}
                onClick={() => {
                  onChange(withEffort(value, effort));
                }}
              >
                {AI_EFFORT_LABELS[effort]}
              </button>
            ))}
          </div>
        </>
      )}
    </Popover>
  );
}
