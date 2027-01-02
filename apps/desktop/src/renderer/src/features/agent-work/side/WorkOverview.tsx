import type { AgentWorkDetail, AgentWorkMessage } from '@relay/shared';
import { setUi } from '../../../state/ui-store';
import { ASSIGNMENT_DOCUMENT } from '../document/assignment-key';
import { jumpToEntry } from '../feed/feed-jump';
import { isInFeed } from '../feed/feed-rows';
import { ASSIGNMENT_TITLE, assignmentOf, lastAnswerOf } from './work-blocks';
import { WorkMessageBlock } from './WorkMessageBlock';
import { WorkOutputsBlock } from './WorkOutputsBlock';

export function WorkOverview({ detail }: { readonly detail: AgentWorkDetail }) {
  const { ref } = detail;
  const assignment = assignmentOf(detail);
  const answer = lastAnswerOf(detail);
  const showAssignment = ({ id }: AgentWorkMessage) => {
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
            showAssignment(assignment);
          }}
        />
      )}
      {answer === null ? null : (
        <WorkMessageBlock
          title="Posledná správa"
          message={answer}
          onOpen={() => {
            jumpToEntry(ref, answer.id);
          }}
        />
      )}
      <WorkOutputsBlock detail={detail} />
    </>
  );
}
