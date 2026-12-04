import type { GreenMailAttachment } from '@relay/local-runtime/testing';
import type { Message } from '@relay/shared/domain';
import { assert } from 'vitest';
import type { InlinePart } from '../../src/protocol/mobile-request';

export const PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
export const PNG = Buffer.from(PNG_BASE64, 'base64');

export const logoPart: GreenMailAttachment = {
  filename: 'logo.png',
  content: PNG,
  cid: 'logo@relay',
  contentType: 'image/png',
};

export const vectorPart: GreenMailAttachment = {
  filename: 'vector.svg',
  content: '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/>',
  cid: 'vector@relay',
  contentType: 'image/svg+xml',
};

export const bytesPart = (
  cid: string,
  bytes: number,
  contentType: string,
): GreenMailAttachment => ({
  filename: `${cid.split('@')[0] ?? 'part'}.bin`,
  content: Buffer.alloc(bytes, 7),
  cid,
  contentType,
});

export const cidTags = (ids: readonly string[]): string =>
  ids.map((id) => `<img src="cid:${id}" alt="${id}">`).join('');

export const partOf = (message: Message, contentId: string): InlinePart => {
  const found = message.attachments.find(
    (attachment) => attachment.contentId?.replace(/^<|>$/g, '') === contentId,
  );
  assert(found?.contentId != null, `no part with Content-ID ${contentId}`);
  return { attachmentId: found.id, contentId: found.contentId, contentType: found.contentType };
};
