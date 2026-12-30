import type { AiModelOption, AiRunnerKind } from '@relay/shared';
import { cx, ProviderLogo } from '@relay/ui';
import { NO_MODELS_LABEL, RUNNER_LABELS } from '../../ai/model-choice/model-labels';
import type { MenuItemProps } from './use-menu-cursor';

export interface ModelRowsProps {
  readonly runner: AiRunnerKind;
  readonly models: readonly AiModelOption[];
  readonly active: string | null;
  readonly cursor: number;
  readonly item: (index: number) => MenuItemProps;
  readonly onPick: (index: number) => void;
}

export function ModelRows({ runner, models, active, cursor, item, onPick }: ModelRowsProps) {
  return (
    <div className="mdlm-list" role="listbox" aria-label="Model">
      {models.length === 0 ? <p className="mdl-none">{NO_MODELS_LABEL}</p> : null}
      {models.map((model, index) => (
        <button
          key={model.id}
          {...item(index)}
          type="button"
          role="option"
          aria-selected={model.id === active}
          className={cx('mrow', index === cursor && 'on', model.id === active && 'cur')}
          onClick={() => {
            onPick(index);
          }}
        >
          <span className="mrow-tx">
            <span className="nm">{model.label}</span>
            <span className="pr">
              <ProviderLogo runner={runner} size={12} />
              {RUNNER_LABELS[runner]}
            </span>
          </span>
          {index < 9 ? <span className="kbd">{index + 1}</span> : null}
        </button>
      ))}
    </div>
  );
}
