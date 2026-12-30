import { Kbd } from '@relay/ui';
import { useEffect } from 'react';
import { useUiStore } from '../../state/ui-store';
import { useConversation } from '../side/chat-store';
import { TOOLBAR_HEIGHT, TOOLBAR_WIDTH } from '../side/citation/toolbar-position';
import { openChatKey } from '../side/use-chat-context';
import { askAboutSelection, askProblem } from './ask-about-selection';
import { ASK_BAR, listenForSelection } from './listen-for-selection';
import { positionIn } from './selection-place';
import { hideSelection, useSelectionStore } from './selection-store';

const ASK_WIDTH = 142;

const useHiddenOnNavigation = (): void => {
  const overlay = useUiStore((state) => state.overlay);
  const place = useUiStore(openChatKey);
  useEffect(() => hideSelection, [overlay, place]);
};

export function AskAboutSelection() {
  const selected = useSelectionStore((state) => state.selected);
  const cited = useConversation(useUiStore(openChatKey)).citations.length;
  useEffect(() => listenForSelection(window), []);
  useHiddenOnNavigation();
  if (selected === null) {
    return null;
  }
  const problem = askProblem(selected.text, cited);
  const width = problem === null ? ASK_WIDTH : TOOLBAR_WIDTH;
  const position = positionIn(selected.place, width);
  if (position === null) {
    return null;
  }
  return (
    <div
      className={`cite-bar ${ASK_BAR}`}
      role="group"
      aria-label="Označený text správy"
      style={{ ...position, width, height: TOOLBAR_HEIGHT }}
      onMouseDown={(event) => {
        event.preventDefault();
      }}
    >
      {problem === null ? (
        <button
          type="button"
          aria-keyshortcuts="Q"
          title="Pridať označený text k otázke pre AI"
          onClick={askAboutSelection}
        >
          Opýtať sa AI
          <Kbd keys={['Q']} />
        </button>
      ) : (
        <p role="status">{problem}</p>
      )}
    </div>
  );
}
