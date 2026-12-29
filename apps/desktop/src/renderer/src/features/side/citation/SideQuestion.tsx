import { Icon } from '@relay/ui';
import { ChatAnswer } from '../ChatAnswer';
import { ChatSteps } from '../ChatSteps';
import type { ChatRunOptions } from '../use-chat-runs';
import type { Citation } from './citation';
import { CitationLink } from './CitationLink';
import { closeSideQuestion, setSideDraft, SIDE_QUESTION_INPUT } from './side-question-store';
import { useSideRun } from './use-side-run';

export interface SideQuestionProps {
  readonly options: ChatRunOptions;
  readonly onReveal: (citation: Citation) => void;
}

export function SideQuestion({ options, onReveal }: SideQuestionProps) {
  const { citation, draft, turn, running, ask } = useSideRun(options);
  if (citation === null) {
    return null;
  }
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
            closeSideQuestion();
            document.getElementById('chat-q')?.focus();
          }}
        >
          <Icon name="x" size={13} />
        </button>
      </header>
      <CitationLink citation={citation} onReveal={onReveal} />
      {turn === null ? null : (
        <div className="aside-log" aria-live="polite">
          <div className="bub">{turn.question}</div>
          <ChatSteps turn={turn} />
          {turn.answer === '' ? null : (
            <ChatAnswer
              text={turn.answer}
              references={turn.references}
              failed={turn.status === 'error'}
            />
          )}
          {turn.foot === '' ? null : <div className="ans-foot">{turn.foot}</div>}
        </div>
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
            setSideDraft(event.target.value);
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
              ask();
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
