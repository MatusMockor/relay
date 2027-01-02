import type { AgentWorkDetail } from '@relay/shared';
import { useId, useMemo, useState } from 'react';
import { entriesInFeed } from '../feed/feed-rows';
import { outputKeyOf, outputsOf } from './work-blocks';
import { WorkOutputRow } from './WorkOutputRow';

const SHOWN_FIRST = 5;
const PARTIAL_TEXT = 'Z načítanej časti';

export interface WorkOutputsBlockProps {
  readonly detail: AgentWorkDetail;
  readonly onMoved?: (() => void) | undefined;
}

export function WorkOutputsBlock({ detail, onMoved }: WorkOutputsBlockProps) {
  const titleId = useId();
  const [all, setAll] = useState(false);
  const { items, complete } = useMemo(() => outputsOf(detail), [detail]);
  const reachable = useMemo(() => new Set(entriesInFeed(detail).map(({ id }) => id)), [detail]);
  if (items.length === 0) {
    return null;
  }
  const shown = all ? items : items.slice(0, SHOWN_FIRST);
  return (
    <section className="aw-more aw-over" aria-labelledby={titleId}>
      <h3>
        <span id={titleId}>Dokumenty a súbory</span>
        {complete ? null : <span className="aw-over-at">{PARTIAL_TEXT}</span>}
      </h3>
      <ul>
        {shown.map((output) => (
          <li key={outputKeyOf(output)}>
            <WorkOutputRow
              work={detail.ref}
              output={output}
              reachable={reachable}
              onMoved={onMoved}
            />
          </li>
        ))}
      </ul>
      {items.length <= SHOWN_FIRST ? null : (
        <button
          type="button"
          className="link aw-over-all"
          aria-expanded={all}
          onClick={() => {
            setAll(!all);
          }}
        >
          {all ? 'Zobraziť menej' : `Zobraziť všetky (${String(items.length)})`}
        </button>
      )}
    </section>
  );
}
