import { createHash } from 'node:crypto';
import type { DeskRequest } from './desk-reply';
import { BOARD, type DeskFile } from './paperclip-issue';

const NAME = /filename="([^"]*)"/;
const TYPE = /content-type:\s*([^\r\n]+)/i;

export const uploadedFile = (
  { contentType, raw }: Pick<DeskRequest, 'contentType' | 'raw'>,
  id: string,
): DeskFile | null => {
  const boundary = /boundary=([^;]+)/.exec(contentType)?.[1];
  const start = raw.indexOf('\r\n\r\n');
  const end = raw.lastIndexOf(`\r\n--${boundary ?? ''}--`);
  if (boundary === undefined || start === -1 || end === -1) {
    return null;
  }
  const head = raw.slice(0, start);
  const content = raw.slice(start + 4, end);
  return {
    id,
    issueCommentId: null,
    originalFilename: NAME.exec(head)?.[1] ?? 'file',
    contentType: TYPE.exec(head)?.[1] ?? 'application/octet-stream',
    byteSize: Buffer.byteLength(content),
    sha256: createHash('sha256').update(content).digest('hex'),
    createdByUserId: BOARD,
    content,
  };
};
