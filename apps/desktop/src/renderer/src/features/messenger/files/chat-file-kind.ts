import type { ChatFile } from '@relay/shared';

const PREVIEW_TYPES: ReadonlySet<string> = new Set([
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'image/bmp',
]);
const MAX_PREVIEW_BYTES = 15 * 1024 * 1024;
const MAX_BADGE_LENGTH = 4;

export const mimeOf = (mimeType: string): string =>
  (mimeType.split(';')[0] ?? '').trim().toLowerCase();

export const isPreviewType = (mimeType: string): boolean => PREVIEW_TYPES.has(mimeOf(mimeType));

export const hasPreview = (file: ChatFile): boolean =>
  file.isImage &&
  file.externalUrl === null &&
  isPreviewType(file.mimeType) &&
  file.sizeBytes <= MAX_PREVIEW_BYTES;

export const fileBadge = (file: Pick<ChatFile, 'name'>): string => {
  const extension = /\.([a-z0-9]{1,8})$/i.exec(file.name)?.[1] ?? '';
  if (extension === '' || extension.length > MAX_BADGE_LENGTH) {
    return 'SÚBOR';
  }
  return extension.toUpperCase();
};
