import { type AgentRun, type AgentRunState, NO_RUN_FACTS } from '@relay/shared/domain';
import { isWithinWindow } from '../core/shown-window';
import { titleOf } from '../core/text';
import { toIso } from '../core/timestamp';
import type { PaperclipActivity, PaperclipRunContext } from './paperclip-activity';
import { eventOfCard } from './paperclip-card-event';
import { isUrgent, needOf } from './paperclip-card-need';
import { codeOf } from './paperclip-code';
import { reasonOf } from './paperclip-reasons';
import type { PaperclipCard } from './paperclip-schemas';
import { webLink } from './paperclip-web-link';
import { issueIdOfCard, issueOfCard, paperclipWorkOf } from './paperclip-work-ref';

const FAILURE_CARDS = new Set(['failed_run', 'agent_error_alert', 'recovery_action']);
const TASK_SUBJECTS = new Set(['interaction', 'run']);

export const isFailureCard = ({ sourceKind }: PaperclipCard): boolean =>
  FAILURE_CARDS.has(sourceKind);

const cardState = (card: PaperclipCard): AgentRunState =>
  isFailureCard(card) ? 'failed' : 'needsMe';

const leadCards = (cards: readonly PaperclipCard[]): PaperclipCard[] => {
  const ids = new Set(cards.map((card) => card.id));
  return cards.filter(({ id, obligationKey, obligationLeadId }) => {
    if (!obligationKey || !obligationLeadId || !ids.has(obligationLeadId)) {
      return true;
    }
    return id === obligationLeadId;
  });
};

const onlyRunnerOf = (
  issueId: string | null,
  { live, finished }: PaperclipActivity,
): string | null => {
  const runners = new Set(
    [...live, ...finished]
      .filter((run) => issueId !== null && run.issueId === issueId)
      .map(({ agentId }) => agentId),
  );
  const [only = null] = runners;
  return runners.size === 1 ? only : null;
};

const agentOf = (card: PaperclipCard, activity: PaperclipActivity): string | null => {
  const assignee =
    card.subject.metadata?.assigneeAgentId ?? card.relatedIssue?.metadata?.assigneeAgentId;
  const agentId = assignee ?? onlyRunnerOf(issueIdOfCard(card), activity);
  return (
    card.detail?.agentName ?? card.originAgentName ?? activity.agentNames.get(agentId ?? '') ?? null
  );
};

const cardTitle = ({ subject }: PaperclipCard, issueTitle: string | null | undefined): string =>
  TASK_SUBJECTS.has(subject.kind ?? '')
    ? titleOf(issueTitle, subject.title)
    : titleOf(subject.title, issueTitle);

export const shownCards = (
  cards: readonly PaperclipCard[],
  { now }: PaperclipRunContext,
): PaperclipCard[] =>
  leadCards(
    cards.filter((card) =>
      isWithinWindow({ state: cardState(card), updatedAt: card.activityAt }, now),
    ),
  );

const eventsOf = (
  card: PaperclipCard,
  state: AgentRunState,
  activity: PaperclipActivity,
): AgentRun['events'] => {
  const event = state === 'failed' || state === 'needsMe' ? eventOfCard(card, activity) : null;
  if (event !== null) {
    return [event];
  }
  return state === 'needsMe' ? [] : null;
};

export const toCardRun = (
  card: PaperclipCard,
  state: AgentRunState,
  activity: PaperclipActivity,
  { webUrl, now }: PaperclipRunContext,
): AgentRun => {
  const { company } = activity;
  const issueId = issueIdOfCard(card);
  const issue = issueOfCard(card);
  const known = activity.issues.find(({ id }) => id === issueId);
  const issueTitle = issue?.title ?? known?.title;
  const isWaiting = state === 'needsMe';
  return {
    ...NO_RUN_FACTS,
    source: 'paperclip',
    id: `${company.id}/card/${card.id}`,
    title: cardTitle(card, issueTitle),
    code: codeOf(issue?.identifier ?? known?.identifier),
    events: eventsOf(card, state, activity),
    state,
    detail: card.detail?.failureReasonExcerpt ?? reasonOf(card),
    project: company.name,
    machine: null,
    url: webLink(card.subject.href, webUrl),
    updatedAt: toIso(card.activityAt),
    work: paperclipWorkOf(company.id, issueId),
    agent: agentOf(card, activity),
    need: isWaiting ? needOf(card) : null,
    urgent: isWaiting && isUrgent(card, now),
  };
};
