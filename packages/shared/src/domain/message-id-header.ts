import { z } from 'zod';

export const MessageIdHeaderSchema = z
  .string()
  .max(998)
  .regex(/^<[^<>\s@]+@[^<>\s@]+>$/);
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
