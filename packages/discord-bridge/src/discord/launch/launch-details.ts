import { clip, singleLine } from '../text/markdown';
import type { AcceptedLaunch } from '../draft/launch-draft';

const EXCERPT_LIMIT = 160;

export const LAUNCH_HISTORY_MS = 14 * 24 * 60 * 60 * 1_000;

export interface LaunchDetails {
  requestKey: string;
  excerpt: string | null;
  projectTitle: string;
  modelLabel: string;
}

export interface KeptLaunchDetails {
  readonly since: Date;
  readonly launching: () => readonly string[];
}

export interface LaunchDetailsRepository {
  save(details: LaunchDetails): Promise<void>;
  prune(kept: KeptLaunchDetails): Promise<void>;
}

export const detailsOf = ({
  modelLabel,
  projectTitle,
  request: { messages, requestKey },
}: AcceptedLaunch): LaunchDetails => {
  const text = messages.map((message) => singleLine(message.text)).find((line) => line !== '');
  return {
    requestKey,
    excerpt: text === undefined ? null : clip(text, EXCERPT_LIMIT),
    projectTitle,
    modelLabel,
  };
};
