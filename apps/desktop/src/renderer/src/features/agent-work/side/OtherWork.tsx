import type { AgentWorkRef } from '@relay/shared';
import { cx, moveRovingFocus } from '@relay/ui';
import { useId } from 'react';
import { RUN_STATE } from '../../agents/source-meta';
import { runKeyOf } from '../../agents/run-key';
import { useOpenRun } from '../../agents/use-open-run';
import { otherRunsOf, useWorkRuns } from '../runs/use-work-runs';
import { SOURCE_WORDS } from '../source-words';

const WAITING_TITLE = 'Ďalšie na teba čakajú';

export function OtherWork({ work }: { readonly work: AgentWorkRef }) {
  const titleId = useId();
  const openRun = useOpenRun();
  const { waiting, runs } = otherRunsOf(work, useWorkRuns(work.source));
  if (runs.length === 0) {
    return null;
  }
  return (
    <section className="aw-more" aria-labelledby={titleId}>
      <h3 id={titleId}>{waiting ? WAITING_TITLE : SOURCE_WORDS[work.source].others}</h3>
      <ul
        onKeyDown={(event) => {
          moveRovingFocus(event, {
            selector: 'button',
            current: 0,
            count: runs.length,
            vertical: true,
          });
        }}
      >
        {runs.map((run, index) => (
          <li key={runKeyOf(run)}>
            <button
              type="button"
              tabIndex={index === 0 ? 0 : -1}
              title={run.title}
              onClick={() => {
                openRun(run);
              }}
            >
              <span className={cx('ag-dot', `ag-dot-${run.state}`)} aria-hidden="true" />
              <span className="aw-more-t">{run.title}</span>
              <span className="sr-only">{RUN_STATE[run.state].label}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
