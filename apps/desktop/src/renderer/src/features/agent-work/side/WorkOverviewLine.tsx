import type { AgentWorkDetail } from '@relay/shared';
import { cx, Icon } from '@relay/ui';
import { useId, useState } from 'react';
import { useLayout } from '../../shell/use-layout';
import { ASSIGNMENT_TITLE, assignmentOf, lastAnswerOf, outputsOf } from './work-blocks';
import { WorkOverview } from './WorkOverview';

const partsOf = (detail: AgentWorkDetail): readonly string[] => {
  const outputs = outputsOf(detail).items.length;
  return [
    ...(assignmentOf(detail) === null ? [] : [ASSIGNMENT_TITLE[detail.ref.source]]),
    ...(lastAnswerOf(detail) === null ? [] : ['Posledná správa']),
    ...(outputs === 0 ? [] : [`Dokumenty a súbory (${String(outputs)})`]),
  ];
};

export function WorkOverviewLine({ detail }: { readonly detail: AgentWorkDetail }) {
  const { narrow } = useLayout();
  const [open, setOpen] = useState(false);
  const contentId = useId();
  const parts = partsOf(detail);
  if (!narrow || parts.length === 0) {
    return null;
  }
  return (
    <div className="aw-line">
      <button
        type="button"
        className={cx('aw-line-b', open && 'open')}
        aria-expanded={open}
        aria-controls={open ? contentId : undefined}
        onClick={() => {
          setOpen(!open);
        }}
      >
        <Icon name="down" size={14} />
        <span>{parts.join(' · ')}</span>
      </button>
      {open ? (
        <div id={contentId} className="aw-line-c">
          <WorkOverview
            detail={detail}
            onMoved={() => {
              setOpen(false);
            }}
          />
        </div>
      ) : null}
    </div>
  );
}
