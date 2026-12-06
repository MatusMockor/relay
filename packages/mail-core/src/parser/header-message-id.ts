import { simpleParser } from 'mailparser';
import { firstMessageId } from './message-ids';

const HEADER_ENDS = [
  { marker: '\r\n\r\n', length: 4 },
  { marker: '\n\n', length: 2 },
];

const PARSER_OPTIONS = { skipHtmlToText: true, skipTextToHtml: true, skipImageLinks: true };

export const headerBlockOf = (source: Uint8Array): Buffer => {
  const bytes = Buffer.from(source.buffer, source.byteOffset, source.byteLength);
  const ends = HEADER_ENDS.map(({ marker, length }) => {
    const found = bytes.indexOf(marker);
    return found === -1 ? bytes.length : found + length;
  });
  return bytes.subarray(0, Math.min(...ends));
};

export const messageIdOf = async (source: Uint8Array): Promise<string | null> => {
  const parsed = await simpleParser(headerBlockOf(source), PARSER_OPTIONS);
  return firstMessageId(parsed.messageId);
};
