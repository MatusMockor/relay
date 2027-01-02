import type { AgentWorkDetail, AgentWorkMessage } from '@relay/shared';
import { setUi } from '../../../state/ui-store';
import { ASSIGNMENT_DOCUMENT } from '../document/assignment-key';
import { jumpToEntry } from '../feed/feed-jump';
import { isInFeed } from '../feed/feed-rows';
import { ASSIGNMENT_TITLE, assignmentOf, lastAnswerOf } from './work-blocks';
import { WorkMessageBlock } from './WorkMessageBlock';
import { WorkOutputsBlock } from './WorkOutputsBlock';

export interface WorkOverviewProps {
  readonly detail: AgentWorkDetail;
  readonly onMoved?: () => void;
}

export function WorkOverview({ detail, onMoved }: WorkOverviewProps) {
  const { ref } = detail;
  const assignment = assignmentOf(detail);
  const answer = lastAnswerOf(detail);
  const show = ({ id }: AgentWorkMessage) => {
    onMoved?.();
    if (isInFeed(detail, id)) {
      jumpToEntry(ref, id);
      return;
    }
    setUi({ workDocument: ASSIGNMENT_DOCUMENT, rightNarrow: null });
  };
  return (
    <>
      {assignment === null ? null : (
        <WorkMessageBlock
          title={ASSIGNMENT_TITLE[ref.source]}
          message={assignment}
          onOpen={() => {
            show(assignment);
          }}
        />
      )}
      {answer === null ? null : (
        <WorkMessageBlock
          title="Posledná správa"
          message={answer}
          onOpen={() => {
            show(answer);
          }}
        />
      )}
      <WorkOutputsBlock detail={detail} onMoved={onMoved} />
    </>
  );
}
