import type { AgentWorkDetail } from '@relay/shared';
import { useId, useMemo, useState } from 'react';
import { isInFeed } from '../feed/feed-rows';
import { outputKeyOf, outputsOf, type WorkOutput } from './work-blocks';
import { WorkOutputRow } from './WorkOutputRow';

const SHOWN_FIRST = 5;
const PARTIAL_TEXT = 'Z načítanej časti';

const isReachable = (detail: AgentWorkDetail, output: WorkOutput): boolean =>
  output.kind === 'file' && output.entryId !== null && isInFeed(detail, output.entryId);

export function WorkOutputsBlock({ detail }: { readonly detail: AgentWorkDetail }) {
  const titleId = useId();
  const [all, setAll] = useState(false);
  const { items, complete } = useMemo(() => outputsOf(detail), [detail]);
  if (items.length === 0) {
    return null;
  }
  const shown = all ? items : items.slice(0, SHOWN_FIRST);
  return (
    <section className="aw-more aw-over" aria-labelledby={titleId}>
      <h3 id={titleId}>
        Dokumenty a súbory
        {complete ? null : <span className="aw-over-at">{PARTIAL_TEXT}</span>}
      </h3>
      <ul>
        {shown.map((output) => (
          <li key={outputKeyOf(output)}>
            <WorkOutputRow
              work={detail.ref}
              output={output}
              reachable={isReachable(detail, output)}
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
