import { simpleParser } from 'mailparser';
import { firstMessageId } from './message-ids';

const LF = 0x0a;
const CR = 0x0d;

const PARSER_OPTIONS = { skipHtmlToText: true, skipTextToHtml: true, skipImageLinks: true };

const isBlankLine = (bytes: Buffer, start: number, end: number): boolean =>
  end === start || (end === start + 1 && bytes[start] === CR);

const headerEnd = (bytes: Buffer): number => {
  let start = 0;
  for (let end = bytes.indexOf(LF); end !== -1; end = bytes.indexOf(LF, start)) {
    if (isBlankLine(bytes, start, end)) {
      return end + 1;
    }
    start = end + 1;
  }
  return bytes.length;
};

export const headerBlockOf = (source: Uint8Array): Buffer => {
  const bytes = Buffer.from(source.buffer, source.byteOffset, source.byteLength);
  return bytes.subarray(0, headerEnd(bytes));
};

export const messageIdOf = async (source: Uint8Array): Promise<string | null> => {
  const parsed = await simpleParser(headerBlockOf(source), PARSER_OPTIONS);
  return firstMessageId(parsed.messageId);
};
