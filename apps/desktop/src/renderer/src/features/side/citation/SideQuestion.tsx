import { Icon } from '@relay/ui';
import type { SideThread } from '../ai-conversation';
import { closeAside, setAsideDraft } from '../chat-store';
import type { ChatContext } from '../use-chat-context';
import type { TurnRunner } from '../use-turn-runner';
import type { AnswerCitation } from './citation';
import { CitationLink } from './CitationLink';
import { SideTurns } from './SideTurns';
import { useSideRun } from './use-side-run';

export const SIDE_QUESTION_INPUT = 'chat-aside-q';

export interface SideQuestionProps {
  readonly context: ChatContext;
  readonly aside: SideThread;
  readonly runner: TurnRunner;
  readonly onReveal: (citation: AnswerCitation) => void;
}

export function SideQuestion({ context, aside, runner, onReveal }: SideQuestionProps) {
  const { citation, draft, turns } = aside;
  const { running, ask } = useSideRun(context, aside, runner.run);
  return (
    <section className="aside-q" aria-label="Otázka bokom">
      <header>
        <b>Otázka bokom</b>
        <button
          type="button"
          className="cite-x"
          title="Zavrieť"
          aria-label="Zavrieť otázku bokom"
          onClick={() => {
            closeAside(context.key);
            document.getElementById('chat-q')?.focus();
          }}
        >
          <Icon name="x" size={13} />
        </button>
      </header>
      <CitationLink citation={citation} onReveal={onReveal} />
      {turns.length === 0 ? null : (
        <SideTurns turns={turns} onReveal={onReveal} onRetry={runner.retry} />
      )}
      <div className="aside-in">
        <input
          id={SIDE_QUESTION_INPUT}
          placeholder="Opýtaj sa na označený text…"
          autoComplete="off"
          spellCheck={false}
          aria-label="Otázka bokom"
          value={draft}
          onChange={(event) => {
            setAsideDraft(context.key, event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) {
              return;
            }
            if (event.key === 'Escape') {
              event.currentTarget.blur();
              return;
            }
            if (event.key === 'Enter') {
              event.preventDefault();
              if (!event.repeat) {
                ask();
              }
            }
          }}
        />
        <button
          type="button"
          className="send"
          aria-label="Odoslať otázku bokom"
          title="Odoslať (Enter)"
          disabled={running || draft.trim() === ''}
          onClick={ask}
        >
          <Icon name="arrowUp" size={13} strokeWidth={1.9} />
        </button>
      </div>
    </section>
  );
}
