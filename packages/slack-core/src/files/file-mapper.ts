import type { ChatFile } from '@relay/shared/domain';
import { type SlackFile, SlackFileSchema } from '../api/slack-schemas';
import { httpUrlOrNull } from '../text/http-url';

const HIDDEN_MODES: ReadonlySet<string> = new Set(['hidden_by_limit', 'tombstone']);

export const readFiles = (raw: readonly unknown[] | null | undefined): SlackFile[] =>
  (raw ?? []).flatMap((item) => {
    const parsed = SlackFileSchema.safeParse(item);
    return parsed.success && !HIDDEN_MODES.has(parsed.data.mode ?? '') ? [parsed.data] : [];
  });

export const isExternalFile = (file: SlackFile): boolean =>
  file.is_external === true || file.mode === 'external';

export const needsFileInfo = (file: SlackFile): boolean => file.file_access === 'check_file_info';

export const toChatFile = (file: SlackFile): ChatFile => {
  const mimeType = file.mimetype ?? 'application/octet-stream';
  return {
    id: file.id,
    name: file.name ?? file.title ?? file.id,
    mimeType,
    sizeBytes: Math.max(0, Math.trunc(file.size ?? 0)),
    isImage: mimeType.startsWith('image/'),
    externalUrl: isExternalFile(file) ? httpUrlOrNull(file.external_url ?? file.url_private) : null,
  };
};
