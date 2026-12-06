import type { SourceAttachmentMeta } from '@relay/engine';
import { walkAttachments } from './attachment-walk';

export interface ExtractedAttachment {
  readonly filename: string | null;
  readonly contentType: string;
  readonly content: Uint8Array;
}

export const extractAttachment = async (
  source: Uint8Array,
  index: number,
): Promise<ExtractedAttachment | null> => {
  if (!Number.isInteger(index) || index < 0) {
    return null;
  }
  const { kept } = await walkAttachments(source, index);
  if (kept === null) {
    return null;
  }
  const { filename, contentType, content } = kept;
  return { filename, contentType, content };
};

export const describeAttachments = async (source: Uint8Array): Promise<SourceAttachmentMeta[]> =>
  (await walkAttachments(source, null)).metas;
