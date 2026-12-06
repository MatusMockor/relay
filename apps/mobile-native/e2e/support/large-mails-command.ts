import { z } from 'zod';
import { MIN_CONTENT_BYTES } from './large-content.ts';

const Text = z.string().trim().min(1);
const Password = z.string().min(1);
const Bytes = z.coerce.number().int().min(MIN_CONTENT_BYTES);
const Count = z.coerce.number().int().min(1).max(10_000);

export const LargeMailsCommandSchema = z.union([
  z.tuple([z.enum(['attachment', 'unmatched']), Text, Password, Bytes]),
  z.tuple([z.literal('mails'), Text, Password, Bytes, Count]),
  z.tuple([z.literal('plain'), Text, Password, Count]),
]);
export type LargeMailsCommand = z.infer<typeof LargeMailsCommandSchema>;
