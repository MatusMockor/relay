import type { AgentWorkUpload } from '@relay/shared';
import type { AgentAttempt, SentFile } from '../state/new-work-draft';
import type { NewWorkState, WorkFile } from '../state/new-work-store';

interface Matched {
  readonly found: readonly WorkFile[];
  readonly missing: readonly SentFile[];
}

export const sentFileOf = ({ name, bytes, digest }: WorkFile): SentFile => ({
  name,
  size: bytes.byteLength,
  digest,
});

const isSame = (left: SentFile, right: SentFile): boolean =>
  left.name === right.name && left.size === right.size && left.digest === right.digest;

export const matchFiles = (sent: readonly SentFile[], files: readonly WorkFile[]): Matched => {
  const left = [...files];
  const found: WorkFile[] = [];
  const missing: SentFile[] = [];
  for (const wanted of sent) {
    const index = left.findIndex((file) => isSame(sentFileOf(file), wanted));
    const match = index === -1 ? [] : left.splice(index, 1);
    found.push(...match);
    missing.push(...(match.length === 0 ? [wanted] : []));
  }
  return { found, missing };
};

export const filesOfAttempt = (
  { files: sent }: AgentAttempt,
  files: readonly WorkFile[],
): AgentWorkUpload[] =>
  matchFiles(sent, files).found.map(({ name, mimeType, bytes }) => ({ name, mimeType, bytes }));

export const missingFiles = ({
  attempt,
  files,
  phase,
}: Pick<NewWorkState, 'attempt' | 'files' | 'phase'>): readonly SentFile[] =>
  attempt === null || attempt.source === 't3' || phase.kind !== 'uncertain'
    ? []
    : matchFiles(attempt.files, files).missing;
