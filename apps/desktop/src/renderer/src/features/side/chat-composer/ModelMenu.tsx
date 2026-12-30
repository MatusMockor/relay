import { type AiModelCatalogEntries, type AiRunnerKind, modelsOf } from '@relay/shared';
import { type AnchorRect, Popover } from '@relay/ui';
import { useState } from 'react';
import { chosenOption, type ModelChoice, withSelection } from '../../ai/model-choice/model-choice';
import { ModelRows } from './ModelRows';
import { ProviderRail } from './ProviderRail';
import { useMenuCursor } from './use-menu-cursor';

export interface ModelMenuProps {
  readonly anchor: AnchorRect;
  readonly catalog: AiModelCatalogEntries;
  readonly value: ModelChoice;
  readonly onChange: (next: ModelChoice) => void;
  readonly onClose: () => void;
  readonly onLeave: () => void;
}

const activeIn = (
  catalog: AiModelCatalogEntries,
  value: ModelChoice,
  runner: AiRunnerKind,
): string | null => (runner === value.runner ? (chosenOption(catalog, value)?.id ?? null) : null);

const cursorFor = (
  catalog: AiModelCatalogEntries,
  value: ModelChoice,
  runner: AiRunnerKind,
): number => {
  const active = activeIn(catalog, value, runner);
  return Math.max(
    0,
    modelsOf(catalog, runner).findIndex((model) => model.id === active),
  );
};

export function ModelMenu({ anchor, catalog, value, onChange, onClose, onLeave }: ModelMenuProps) {
  const [listed, setListed] = useState(value.runner);
  const models = modelsOf(catalog, listed);
  const pick = (index: number) => {
    const model = models[index];
    if (model === undefined) {
      return;
    }
    onClose();
    onChange(withSelection(catalog, value, listed, model.id));
  };
  const menu = useMenuCursor({
    count: models.length,
    initial: cursorFor(catalog, value, listed),
    numbered: true,
    onPick: pick,
    onLeave,
  });
  return (
    <Popover
      anchor={anchor}
      side="above"
      label="Výber modelu"
      className="mdlm"
      width={300}
      onClose={onClose}
      onKey={menu.onKey}
    >
      <div ref={menu.body} className="mdlm-body" tabIndex={-1} onBlur={menu.onBlur}>
        <ProviderRail
          listed={listed}
          onList={(runner) => {
            setListed(runner);
            menu.setCursor(cursorFor(catalog, value, runner));
          }}
        />
        <ModelRows
          runner={listed}
          models={models}
          active={activeIn(catalog, value, listed)}
          cursor={menu.cursor}
          item={menu.item}
          onPick={pick}
        />
      </div>
    </Popover>
  );
}
