import type { AgentWorkUpload } from '@relay/shared';
import { z } from 'zod';

export const SentFileSchema = z.object({
  name: z.string(),
  size: z.number().int().nonnegative(),
  digest: z.string(),
});
export type SentFile = Readonly<z.infer<typeof SentFileSchema>>;

export interface WorkFile extends AgentWorkUpload {
  readonly digest: string;
}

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

export const uploadOf = ({ name, mimeType, bytes }: WorkFile): AgentWorkUpload => ({
  name,
  mimeType,
  bytes,
});
