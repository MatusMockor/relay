import { z } from 'zod';

const ATEXT = "[A-Za-z0-9!#$%&'*+\\-/=?^_`{|}~]";
const DOT_ATOM = `${ATEXT}+(?:\\.${ATEXT}+)*`;
const NO_FOLD_LITERAL = '\\[[\\x21-\\x5a\\x5e-\\x7e]*\\]';
const MSG_ID = new RegExp(`^<${DOT_ATOM}@(?:${DOT_ATOM}|${NO_FOLD_LITERAL})>$`);

export const MessageIdHeaderSchema = z.string().max(998).regex(MSG_ID);
export type MessageIdHeader = z.infer<typeof MessageIdHeaderSchema>;

const ID_BYTES = 16;

const hexOf = (bytes: Uint8Array): string =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');

export const messageIdHeaderFor = (email: string, random: (bytes: Uint8Array) => void): string => {
  const bytes = new Uint8Array(ID_BYTES);
  random(bytes);
  const domain = email.slice(email.lastIndexOf('@') + 1).toLowerCase();
  return `<${hexOf(bytes)}@${domain}>`;
};
