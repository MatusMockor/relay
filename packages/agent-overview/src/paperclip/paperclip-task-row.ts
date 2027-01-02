import type { AgentRun } from '@relay/shared/domain';
import { isWithinWindow } from '../core/shown-window';
import type { PaperclipActivity, PaperclipRunContext } from './paperclip-activity';
import { eventOfCard } from './paperclip-card-event';
import { isUrgent } from './paperclip-card-need';
import { isFailureCard, toCardRun } from './paperclip-card-run';
import { endedAt, finishedStateOf, isClosedIssue } from './paperclip-endings';
import { liveStateOf } from './paperclip-live-facts';
import { toFinishedRun, toLiveRun } from './paperclip-run-row';
import { LIVE_STATUSES, type PaperclipCard } from './paperclip-schemas';
import type { PaperclipTaskGroup } from './paperclip-task-groups';
import { isBlockedOnOwner, taskStateOf } from './paperclip-task-state';

const HOLDS = new Set(['blocker_attention', 'recovery_action']);
const QUIET_WEIGHT = { critical: 2, suspicious: 1 } as const;

const isRequest = (card: PaperclipCard): boolean =>
  !isFailureCard(card) && !HOLDS.has(card.sourceKind);

const deadlineOf = ({ expiresAt }: PaperclipCard): number =>
  expiresAt ? Date.parse(expiresAt) : Number.MAX_SAFE_INTEGER;

const firstRequest = (cards: readonly PaperclipCard[], now: Date): PaperclipCard | undefined =>
  cards
    .filter(isRequest)
    .sort(
      (left, right) =>
        Number(isUrgent(right, now)) - Number(isUrgent(left, now)) ||
        deadlineOf(left) - deadlineOf(right) ||
        Number(left.sourceKind === 'review') - Number(right.sourceKind === 'review') ||
        Date.parse(right.activityAt) - Date.parse(left.activityAt),
    )
    .at(0);

const quietWeight = ({ quiet }: AgentRun): number => (quiet ? QUIET_WEIGHT[quiet.level] : 0);

const shownLive = (rows: readonly AgentRun[], state: AgentRun['state']): AgentRun | undefined =>
  rows
    .filter((row) => row.state === state)
    .sort(
      (left, right) =>
        quietWeight(right) - quietWeight(left) ||
        Date.parse(right.updatedAt) - Date.parse(left.updatedAt),
    )
    .at(0);

const statusOf = (
  { issueId, cards }: PaperclipTaskGroup,
  { issues }: PaperclipActivity,
): string | null | undefined =>
  issues.find(({ id }) => id === issueId)?.status ??
  cards
    .flatMap(({ subject, relatedIssue }) => [
      subject.kind === 'issue' ? subject : null,
      relatedIssue,
    ])
    .find((issue) => issue?.id === issueId)?.status;

const endedRow = (
  { cards, last }: PaperclipTaskGroup,
  state: AgentRun['state'],
  issueStatus: string | null | undefined,
  activity: PaperclipActivity,
  context: PaperclipRunContext,
): AgentRun | null => {
  const card = cards.find(({ sourceKind, subject }) =>
    state === 'failed'
      ? sourceKind === 'failed_run' && (last === null || subject.id === last.id)
      : state === 'needsMe' && HOLDS.has(sourceKind),
  );
  if (card !== undefined) {
    return toCardRun(card, state, activity, context);
  }
  if (last === null) {
    const [only] = state === 'done' ? [] : cards;
    return only === undefined ? null : toCardRun(only, state, activity, context);
  }
  const isHidden =
    LIVE_STATUSES.has(last.status) ||
    (state === 'failed' && activity.unresolvedIssues.has(last.issueId ?? '')) ||
    (isClosedIssue(issueStatus) && finishedStateOf(last.status) === 'failed') ||
    !isWithinWindow(
      { state: state === 'working' ? 'done' : state, updatedAt: endedAt(last) },
      context.now,
    );
  return isHidden ? null : toFinishedRun(last, { state, issueStatus }, activity, context);
};

export const toTaskRow = (
  group: PaperclipTaskGroup,
  activity: PaperclipActivity,
  context: PaperclipRunContext,
): AgentRun | null => {
  const { cards, live, last, issueId } = group;
  const issueStatus = statusOf(group, activity);
  const request = firstRequest(cards, context.now);
  const state = taskStateOf({
    issueStatus,
    isWaiting: request !== undefined,
    live: live.map(liveStateOf),
    lastRun: last?.status ?? (cards.some(isFailureCard) ? 'failed' : null),
    isHeld:
      cards.some(({ sourceKind }) => HOLDS.has(sourceKind)) ||
      isBlockedOnOwner(activity.issues.find(({ id }) => id === issueId) ?? {}),
  });
  if (state === null) {
    return null;
  }
  if (request !== undefined) {
    return {
      ...toCardRun(request, state, activity, context),
      events: cards.filter(isRequest).flatMap((card) => eventOfCard(card, activity) ?? []),
    };
  }
  if (live.length > 0) {
    const rows = live.map((run) => toLiveRun(run, activity, context));
    return shownLive(rows, state) ?? null;
  }
  return endedRow(group, state, issueStatus, activity, context);
};
