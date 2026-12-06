import type { SourceAttachmentMeta } from '@relay/engine';
import { type AttachmentStream, MailParser } from 'mailparser';

export interface KeptAttachment extends SourceAttachmentMeta {
  readonly content: Uint8Array;
}

export interface AttachmentWalk {
  readonly metas: SourceAttachmentMeta[];
  readonly kept: KeptAttachment | null;
}

const PARSER_OPTIONS = { skipHtmlToText: true, skipTextToHtml: true, skipImageLinks: true };

const isAttachment = (data: unknown): data is AttachmentStream =>
  typeof data === 'object' && data !== null && 'type' in data && data.type === 'attachment';

const metaOf = (attachment: AttachmentStream): SourceAttachmentMeta => ({
  filename: attachment.filename ?? null,
  contentType: attachment.contentType || 'application/octet-stream',
  contentId: attachment.cid ?? null,
});

const consume = (attachment: AttachmentStream, keep: boolean): Promise<Uint8Array | null> =>
  new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    attachment.content.on('data', (chunk: Buffer) => {
      if (keep) {
        chunks.push(chunk);
      }
    });
    attachment.content.on('error', reject);
    attachment.content.on('end', () => {
      attachment.release();
      resolve(keep ? new Uint8Array(Buffer.concat(chunks)) : null);
    });
  });

export const walkAttachments = (
  source: Uint8Array,
  keepAt: number | null,
): Promise<AttachmentWalk> =>
  new Promise((resolve, reject) => {
    const parser = new MailParser(PARSER_OPTIONS);
    const metas: SourceAttachmentMeta[] = [];
    let kept: KeptAttachment | null = null;
    let reading = false;
    const read = (): void => {
      reading = true;
      const data: unknown = parser.read();
      if (data === null) {
        reading = false;
        return;
      }
      if (!isAttachment(data)) {
        read();
        return;
      }
      const meta = metaOf(data);
      const keep = metas.length === keepAt;
      metas.push(meta);
      consume(data, keep).then((content) => {
        kept = content === null ? kept : { ...meta, content };
        read();
      }, reject);
    };
    parser.on('error', reject);
    parser.on('readable', () => {
      if (!reading) {
        read();
      }
    });
    parser.on('end', () => {
      resolve({ metas, kept });
    });
    parser.end(Buffer.from(source));
  });
