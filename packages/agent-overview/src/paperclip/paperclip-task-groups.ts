import type { PaperclipActivity } from './paperclip-activity';
import { byLastEnded, isRefusedRun } from './paperclip-endings';
import type { PaperclipCard, PaperclipFinishedRun, PaperclipLiveRun } from './paperclip-schemas';
import { issueIdOfCard } from './paperclip-work-ref';

export interface PaperclipTaskGroup {
  readonly issueId: string | null;
  readonly cards: readonly PaperclipCard[];
  readonly live: readonly PaperclipLiveRun[];
  readonly last: PaperclipFinishedRun | null;
}

interface RunKey {
  readonly id: string;
  readonly issueId?: string | null | undefined;
}

const keyOf = ({ id, issueId }: RunKey): string => (issueId ? `issue/${issueId}` : `single/${id}`);

const newestPerWork = (runs: readonly PaperclipFinishedRun[]): PaperclipFinishedRun[] => {
  const byWork = new Map<string, PaperclipFinishedRun>();
  runs
    .filter((run) => !isRefusedRun(run))
    .sort(byLastEnded)
    .forEach((run) => {
      const work = run.issueId ?? `agent/${run.agentId}`;
      byWork.set(work, byWork.get(work) ?? run);
    });
  return [...byWork.values()];
};

export const taskGroupsOf = ({
  cards,
  live,
  finished,
}: Pick<PaperclipActivity, 'cards' | 'live' | 'finished'>): PaperclipTaskGroup[] => {
  const groups = new Map<string, PaperclipTaskGroup>();
  const runs = new Map(finished.map((run) => [run.id, run]));
  const add = (key: RunKey, extend: (group: PaperclipTaskGroup) => PaperclipTaskGroup): void => {
    const empty = { issueId: key.issueId ?? null, cards: [], live: [], last: null };
    groups.set(keyOf(key), extend(groups.get(keyOf(key)) ?? empty));
  };
  cards.forEach((card) => {
    const runId = card.subject.id ?? '';
    const issueId = issueIdOfCard(card) ?? runs.get(runId)?.issueId;
    add({ id: runs.has(runId) ? runId : `card/${card.id}`, issueId }, (group) => ({
      ...group,
      cards: [...group.cards, card],
    }));
  });
  live.forEach((run) => {
    add(run, (group) => ({ ...group, live: [...group.live, run] }));
  });
  const busyAgents = new Set(live.filter(({ issueId }) => !issueId).map(({ agentId }) => agentId));
  newestPerWork(finished)
    .filter(({ issueId, agentId }) => issueId || !busyAgents.has(agentId))
    .forEach((run) => {
      add(run, (group) => ({ ...group, last: run }));
    });
  return [...groups.values()];
};
