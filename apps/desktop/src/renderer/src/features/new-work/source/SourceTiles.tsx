import type { AgentSourceKind } from '@relay/shared';
import { cx, moveRovingFocus, rovingTabIndex } from '@relay/ui';
import { type KeyboardEvent, useId } from 'react';
import { SOURCE_NAME } from '../../agents/source-meta';
import { SourceLogo } from '../../connect/SourceLogo';
import { type Availability, tileText } from './source-availability';

export interface SourceTilesProps {
  readonly sources: readonly AgentSourceKind[];
  readonly availability: Readonly<Record<AgentSourceKind, Availability>>;
  readonly value: AgentSourceKind | null;
  readonly disabled: boolean;
  readonly onChange: (source: AgentSourceKind) => void;
}

export function SourceTiles({
  sources,
  availability,
  value,
  disabled,
  onChange,
}: SourceTilesProps) {
  const id = useId();
  const current = value === null ? -1 : sources.indexOf(value);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = moveRovingFocus(event, {
      selector: '[role="radio"]:not(:disabled)',
      current,
      count: disabled ? 0 : sources.length,
      vertical: true,
    });
    const source = target === null ? undefined : sources[target];
    if (source !== undefined && source !== value) {
      onChange(source);
    }
  };
  return (
    <div
      className="nw-tiles"
      role="radiogroup"
      aria-label="Komu zadať prácu"
      aria-disabled={disabled || undefined}
      onKeyDown={onKeyDown}
    >
      {sources.map((source, index) => {
        const selected = source === value;
        const state = availability[source];
        return (
          <button
            key={source}
            type="button"
            role="radio"
            className={cx('nw-tile', selected && 'on', state.kind)}
            aria-checked={selected}
            aria-labelledby={`${id}-${source}-name`}
            aria-describedby={`${id}-${source}-use`}
            tabIndex={rovingTabIndex(index, current)}
            disabled={disabled}
            onClick={() => {
              onChange(source);
            }}
          >
            <SourceLogo source={source} size={20} />
            <span>
              <b id={`${id}-${source}-name`}>{SOURCE_NAME[source]}</b>
              <small id={`${id}-${source}-use`}>{tileText(source, state)}</small>
            </span>
          </button>
        );
      })}
    </div>
  );
}
