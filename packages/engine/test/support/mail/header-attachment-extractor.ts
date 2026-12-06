import type { AttachmentContent, AttachmentExtractor, SourceAttachmentMeta } from '../../../src';

interface HeaderAttachment extends SourceAttachmentMeta {
  readonly content: Uint8Array;
}

const ATTACHMENT_HEADER = /^X-Test-Attachment-\d+: ([^|]*)\|([^|]*)\|(.*?)(?:\|cid=([^|]*))?$/i;

export const attachmentHeader = (
  filename: string,
  contentType: string,
  content: string,
  contentId?: string,
) => `${filename}|${contentType}|${content}${contentId === undefined ? '' : `|cid=${contentId}`}`;

export const headerAttachments = (source: Uint8Array): HeaderAttachment[] => {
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
  readonly extracted: { readonly index: number; readonly bytes: number }[] = [];

  describe(source: Uint8Array): Promise<SourceAttachmentMeta[]> {
    return Promise.resolve(
      headerAttachments(source).map(({ filename, contentType, contentId }) => ({
        filename,
        contentType,
        contentId,
      })),
    );
  }

  extract(source: Uint8Array, index: number): Promise<AttachmentContent | null> {
    const found = headerAttachments(source)[index];
    if (found === undefined) {
      return Promise.resolve(null);
    }
    const { filename, contentType, content } = found;
    this.extracted.push({ index, bytes: content.byteLength });
    return Promise.resolve({ filename, contentType, content });
  }
}
