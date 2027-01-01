import type { AgentWorkRef } from '@relay/shared';
import { returnFiles } from '../../sent-files/return-files';
import { matchFiles } from '../../sent-files/sent-files';
import { patchWorkComposer, workComposerOf } from './work-composer-store';
import { draftOfUpload } from './work-files';

export const takeBackFiles = async (
  work: AgentWorkRef,
  picked: readonly File[],
): Promise<readonly string[]> => {
  const { send: asked } = workComposerOf(work);
  if (asked.kind !== 'uncertain') {
    return [];
  }
  const { attempt } = asked;
  const { found, problems } = await returnFiles(picked, attempt.files, asked.uploads);
  const { send } = workComposerOf(work);
  if (send.kind !== 'uncertain' || send.attempt !== attempt) {
    return [];
  }
  const returned = matchFiles(attempt.files, [...send.uploads, ...found]);
  patchWorkComposer(work, {
    send: { ...send, uploads: returned.found },
    files: returned.found.map(draftOfUpload),
    lostFiles: returned.missing.map(({ name }) => name),
  });
  return problems;
};
