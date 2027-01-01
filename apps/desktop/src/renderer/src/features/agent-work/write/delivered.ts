import type { AgentWorkEntry, AgentWorkMessage } from '@relay/shared';

export interface SentWork {
  readonly text: string;
  readonly fileNames: readonly string[];
}

export interface FeedMark {
  readonly afterId: string | null;
  readonly knownCount: number;
}

const plain = (text: string): string => text.replace(/\s+/g, ' ').trim();

const carriesText = (markdown: string, { text, fileNames }: SentWork): boolean => {
  const sent = plain(text);
  const shown = plain(markdown);
  return sent === shown || (fileNames.length > 0 && sent !== '' && shown.includes(sent));
};

const carriesFiles = ({ files }: AgentWorkMessage, { fileNames }: SentWork): boolean =>
  fileNames.length > 0 && fileNames.every((name) => files.some((file) => file.name === name));

const isSame = (message: AgentWorkMessage, sent: SentWork): boolean =>
  plain(sent.text) === '' ? carriesFiles(message, sent) : carriesText(message.markdown, sent);

const countSame = (entries: readonly AgentWorkEntry[], sent: SentWork): number =>
  entries.filter(
    (entry) => entry.kind === 'message' && entry.author.kind === 'me' && isSame(entry, sent),
  ).length;

export const feedMarkOf = (entries: readonly AgentWorkEntry[], sent: SentWork): FeedMark => ({
  afterId: entries.at(-1)?.id ?? null,
  knownCount: countSame(entries, sent),
});

export const wasDelivered = (
  entries: readonly AgentWorkEntry[],
  sent: SentWork,
  { afterId, knownCount }: FeedMark,
): boolean => {
  const index = entries.findIndex(({ id }) => id === afterId);
  return index < 0
    ? countSame(entries, sent) > knownCount
    : countSame(entries.slice(index + 1), sent) > 0;
};
