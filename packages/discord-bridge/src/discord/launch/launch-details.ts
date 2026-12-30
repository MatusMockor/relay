import { clip, singleLine } from '../text/markdown';
import type { AcceptedLaunch } from '../draft/launch-draft';

const EXCERPT_LIMIT = 160;

export interface LaunchDetails {
  requestKey: string;
  excerpt: string | null;
  projectTitle: string;
  modelLabel: string;
}

export interface LaunchDetailsRepository {
  save(details: LaunchDetails): Promise<void>;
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
