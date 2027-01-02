import type { AgentRun } from '@relay/shared/domain';
import type { PaperclipActivity, PaperclipRunContext } from './paperclip-activity';
import { shownCards } from './paperclip-card-run';
import { finishedStateOf } from './paperclip-endings';
import { taskGroupsOf } from './paperclip-task-groups';
import { toTaskRow } from './paperclip-task-row';

const AGENT_ERROR = 'agent_error_alert';

export const toPaperclipRuns = (
  activity: PaperclipActivity,
  context: PaperclipRunContext,
): AgentRun[] => {
  const shown = { ...activity, cards: shownCards(activity.cards, context) };
  const rows = taskGroupsOf(shown).map((group) => ({
    group,
    row: toTaskRow(group, shown, context),
  }));
  const failedAgents = new Set(
    rows
      .filter(({ row }) => row?.state === 'failed' || row?.state === 'needsMe')
      .flatMap(({ group: { last } }) =>
        last !== null && finishedStateOf(last.status) === 'failed' ? [last.agentId] : [],
      ),
  );
  const isExplained = ({ sourceKind, subject }: PaperclipActivity['cards'][number]): boolean =>
    sourceKind === AGENT_ERROR && failedAgents.has(subject.id ?? '');
  return rows.flatMap(({ group, row }) =>
    row === null || group.cards.some(isExplained) ? [] : [row],
  );
};
