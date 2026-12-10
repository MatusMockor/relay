import { type ExpungeRequest, MAX_EXPUNGE_TARGETS, ValidationError } from '@relay/engine';
import { IMAP_UID_MAX, ImapUidSchema } from '@relay/shared/domain';
import { z } from 'zod';

const ExpungeTargetSchema = z.object({
  uid: ImapUidSchema,
  messageId: z.string().min(1).nullable(),
  emailId: z.string().min(1).nullable(),
});

const hasDistinctUids = (targets: readonly { readonly uid: number }[]): boolean =>
  new Set(targets.map((target) => target.uid)).size === targets.length;

const ExpungeRequestSchema = z.object({
  uidValidity: z.number().int().min(1).max(IMAP_UID_MAX),
  targets: z
    .array(ExpungeTargetSchema)
    .max(MAX_EXPUNGE_TARGETS)
    .refine(hasDistinctUids, 'Expunge targets must have distinct UIDs'),
});

export const parseExpungeRequest = (request: ExpungeRequest): ExpungeRequest => {
  const parsed = ExpungeRequestSchema.safeParse(request);
  if (!parsed.success) {
    throw new ValidationError(`Invalid expunge request: ${parsed.error.message}`);
  }
  return parsed.data;
};
