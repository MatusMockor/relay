import { useAppContext } from '../../../data/hooks/services-context';
import { dayAndTime } from '../../agents/run-time';
import { MessengerState } from '../../messenger/MessengerState';
import { WorkFiles } from '../feed/WorkFiles';
import { Markdown } from '../markdown/Markdown';
import { ASSIGNMENT_TITLE, assignmentOf } from '../side/work-blocks';
import { useWork } from '../live/work-store';
import { useOpenedWork } from '../work-context';
import { WorkPage } from './WorkPage';

export function AssignmentPane() {
  const { work } = useOpenedWork();
  const now = useAppContext().now?.() ?? new Date();
  const detail = useWork(work).detail;
  const assignment = detail === null ? null : assignmentOf(detail);
  const at = assignment?.at ?? null;
  return (
    <WorkPage
      title={ASSIGNMENT_TITLE[work.source]}
      moment={at === null ? null : dayAndTime(at, now)}
    >
      {assignment === null ? (
        <MessengerState title="Zadanie sa nenašlo" text="Ukáže sa, keď sa úloha načíta." />
      ) : (
        <div className="aw-page-in">
          <Markdown text={assignment.markdown} />
          <WorkFiles files={assignment.files} />
        </div>
      )}
    </WorkPage>
  );
}
