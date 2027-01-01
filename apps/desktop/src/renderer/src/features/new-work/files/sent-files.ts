import type { AgentWorkUpload } from '@relay/shared';
import { matchFiles, type SentFile, uploadOf, type WorkFile } from '../../sent-files/sent-files';
import type { AgentAttempt } from '../state/new-work-draft';
import type { NewWorkState } from '../state/new-work-store';

export const filesOfAttempt = (
  { files: sent }: AgentAttempt,
  files: readonly WorkFile[],
): AgentWorkUpload[] => matchFiles(sent, files).found.map(uploadOf);

export const missingFiles = ({
  attempt,
  files,
  phase,
}: Pick<NewWorkState, 'attempt' | 'files' | 'phase'>): readonly SentFile[] =>
  attempt === null || attempt.source === 't3' || phase.kind !== 'uncertain'
    ? []
    : matchFiles(attempt.files, files).missing;
