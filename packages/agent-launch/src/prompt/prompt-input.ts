import type { LaunchFolder, LaunchRequest } from '../contract';
import type { MissingAttachment } from '../ports';

export interface LaunchPromptInput {
  request: LaunchRequest;
  projectTitle: string;
  folder: LaunchFolder | null;
  boundaryId: string;
  replyStyle: string;
  missingAttachments: readonly MissingAttachment[];
}

export const MAX_STYLE_LENGTH = 5_000;
