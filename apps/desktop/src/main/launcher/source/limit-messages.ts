import type { SourceMessage } from '@relay/agent-launch';

const MAX_MESSAGES = 40;

export interface LimitedMessages {
  readonly messages: SourceMessage[];
  readonly omitted: number;
}

const byTime = (left: SourceMessage, right: SourceMessage): number =>
  Date.parse(left.sentAt) - Date.parse(right.sentAt);

export const limitMessages = (all: readonly SourceMessage[]): LimitedMessages => {
  const ordered = all.toSorted(byTime);
  if (ordered.length <= MAX_MESSAGES) {
    return { messages: ordered, omitted: 0 };
  }
  return {
    messages: [...ordered.slice(0, 1), ...ordered.slice(1 - MAX_MESSAGES)],
    omitted: ordered.length - MAX_MESSAGES,
  };
};

export const omissionNote = (omitted: number): string | null =>
  omitted === 0
    ? null
    : `Medzi prvou a druhou citovanou správou je pre dĺžku vynechaných správ: ${String(omitted)}.`;
