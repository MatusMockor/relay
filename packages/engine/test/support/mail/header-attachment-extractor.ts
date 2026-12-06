import type { AttachmentExtractor, SourceAttachment } from '../../../src';

const ATTACHMENT_HEADER = /^X-Test-Attachment-\d+: ([^|]*)\|([^|]*)\|(.*?)(?:\|cid=([^|]*))?$/i;

export const attachmentHeader = (
  filename: string,
  contentType: string,
  content: string,
  contentId?: string,
) => `${filename}|${contentType}|${content}${contentId === undefined ? '' : `|cid=${contentId}`}`;

export const headerAttachments = (source: Uint8Array): SourceAttachment[] => {
  const text = new TextDecoder().decode(source);
  const end = text.indexOf('\r\n\r\n');
  return (end === -1 ? text : text.slice(0, end)).split('\r\n').flatMap((line) => {
    const match = ATTACHMENT_HEADER.exec(line);
    if (match === null) {
      return [];
    }
    return [
      {
        filename: match[1] ?? null,
        contentType: match[2] ?? 'application/octet-stream',
        content: new TextEncoder().encode(match[3] ?? ''),
        contentId: match[4] ?? null,
      },
    ];
  });
};

export class HeaderAttachmentExtractor implements AttachmentExtractor {
  extractAll(source: Uint8Array): Promise<SourceAttachment[]> {
    return Promise.resolve(headerAttachments(source));
  }
}
