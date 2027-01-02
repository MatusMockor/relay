import { createHash } from 'node:crypto';
import type { AgentWorkUpload } from '@relay/shared/domain';

export const writeFingerprint = (
  content: unknown,
  files: readonly AgentWorkUpload[] = [],
): string => {
  const described = files.map(({ name, mimeType, bytes }) => [name, mimeType, bytes.byteLength]);
  const hash = createHash('sha256').update(JSON.stringify([content, described]));
  files.forEach(({ bytes }) => {
    hash.update(bytes);
  });
  return hash.digest('hex');
};
