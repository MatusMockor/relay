import type {
  AgentWorkAuthor,
  AgentWorkDocumentCard,
  AgentWorkEntry,
  AgentWorkMessage,
  AgentWorkStep,
} from '@relay/shared';

export type WorkContent = AgentWorkMessage | AgentWorkDocumentCard;

export interface FeedDraft {
  readonly key: string;
  readonly author: AgentWorkAuthor;
  readonly at: string | null;
  readonly steps: readonly AgentWorkStep[];
  readonly content: WorkContent | null;
}

interface Turn {
  readonly end: number;
  readonly closed: boolean;
  readonly drafts: readonly FeedDraft[];
}

const stepsDraft = (
  steps: readonly AgentWorkStep[],
  author: AgentWorkAuthor,
): readonly FeedDraft[] => {
  const first = steps[0];
  return first === undefined ? [] : [{ key: first.id, author, at: first.at, steps, content: null }];
};

const isPresentNote = ({ at, detail }: AgentWorkStep): boolean => at === null && detail === null;

const contentDrafts = (
  content: WorkContent,
  steps: readonly AgentWorkStep[],
  agent: AgentWorkAuthor,
): readonly FeedDraft[] => {
  const author = content.kind === 'message' ? content.author : agent;
  if (author.kind !== 'agent') {
    return [
      ...stepsDraft(
        steps.filter((step) => !isPresentNote(step)),
        agent,
      ),
      ...stepsDraft(steps.filter(isPresentNote), agent),
      { key: content.id, author, at: content.at, steps: [], content },
    ];
  }
  const first = steps[0];
  return [{ key: first?.id ?? content.id, author, at: first?.at ?? content.at, steps, content }];
};

const turnsFrom = (
  entries: readonly AgentWorkEntry[],
  start: number,
  agent: AgentWorkAuthor,
): readonly Turn[] => {
  const turns: Turn[] = [];
  let steps: AgentWorkStep[] = [];
  entries.slice(start).forEach((entry, offset) => {
    if (entry.kind === 'step') {
      steps.push(entry);
      return;
    }
    const end = start + offset + 1;
    turns.push({ end, closed: true, drafts: contentDrafts(entry, steps, agent) });
    steps = [];
  });
  return steps.length === 0
    ? turns
    : [...turns, { end: entries.length, closed: false, drafts: stepsDraft(steps, agent) }];
};

const firstChange = (
  known: readonly AgentWorkEntry[],
  entries: readonly AgentWorkEntry[],
): number => {
  const changed = entries.findIndex((entry, index) => entry !== known[index]);
  return changed < 0 ? entries.length : changed;
};

export class FeedDrafts {
  private entries: readonly AgentWorkEntry[] = [];
  private turns: readonly Turn[] = [];
  private agentName: string | null = null;

  of(entries: readonly AgentWorkEntry[], agent: AgentWorkAuthor): readonly FeedDraft[] {
    const kept = this.unchangedTurns(entries, agent);
    this.turns = [...kept, ...turnsFrom(entries, kept.at(-1)?.end ?? 0, agent)];
    this.entries = entries;
    this.agentName = agent.name;
    return this.turns.flatMap(({ drafts }) => drafts);
  }

  private unchangedTurns(
    entries: readonly AgentWorkEntry[],
    agent: AgentWorkAuthor,
  ): readonly Turn[] {
    if (agent.name !== this.agentName) {
      return [];
    }
    const change = firstChange(this.entries, entries);
    const ended = change === entries.length && entries.length === this.entries.length;
    return ended ? this.turns : this.turns.filter(({ end, closed }) => closed && end <= change);
  }
}
