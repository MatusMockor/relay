import { CHAT_QUOTE_LIMIT } from '@relay/shared';
import { Kbd } from '@relay/ui';
import { TOOLBAR_HEIGHT, TOOLBAR_WIDTH, type ToolbarPosition } from './toolbar-position';
import { type CitationKeyActions, useCitationKeys } from './use-citation-keys';

export interface CitationToolbarProps extends CitationKeyActions {
  readonly position: ToolbarPosition;
  readonly full: boolean;
}

export function CitationToolbar({ position, full, ...actions }: CitationToolbarProps) {
  useCitationKeys(actions);
  return (
    <div
      className="cite-bar"
      role="group"
      aria-label="Označený text odpovede"
      style={{ ...position, width: TOOLBAR_WIDTH, height: TOOLBAR_HEIGHT }}
      onMouseDown={(event) => {
        event.preventDefault();
      }}
    >
      <button
        type="button"
        aria-keyshortcuts="Q"
        disabled={full}
        title={
          full
            ? `Najviac ${String(CHAT_QUOTE_LIMIT)} citácií v jednej otázke`
            : 'Pridať citáciu k otázke'
        }
        onClick={actions.onCite}
      >
        Citovať
        <Kbd keys={['Q']} />
      </button>
      <button
        type="button"
        aria-keyshortcuts="B"
        title="Opýtať sa bez zmeny hlavnej konverzácie"
        onClick={actions.onAside}
      >
        Opýtať sa bokom
        <Kbd keys={['B']} />
      </button>
    </div>
  );
}
