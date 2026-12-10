import { z } from 'zod';

export const IMAP_UID_MAX = 4_294_967_295;
export const MAX_EXPUNGE_TARGETS = 500;

const GMAIL_MESSAGE_ID_MAX = 18_446_744_073_709_551_615n;

export const ImapUidSchema = z.number().int().min(1).max(IMAP_UID_MAX);
export const ImapUidListSchema = z.array(ImapUidSchema);

const GMAIL_MESSAGE_ID = /^[1-9]\d{0,19}$/;

export const GmailMessageIdSchema = z
  .string()
  .refine(
    (id) => GMAIL_MESSAGE_ID.test(id) && BigInt(id) <= GMAIL_MESSAGE_ID_MAX,
    'Gmail message id must be an unsigned 64-bit decimal',
  );

export const ImapIdentityRowSchema = z.object({
  uid: ImapUidSchema,
  emailId: z.string().optional(),
  envelope: z.object({ messageId: z.string().optional() }).optional(),
});
export type ImapIdentityRow = z.infer<typeof ImapIdentityRowSchema>;

const ExpungeTargetSchema = z.object({
  uid: ImapUidSchema,
  messageId: z.string().min(1).nullable(),
  emailId: z.string().min(1).nullable(),
});

const hasDistinctUids = (targets: readonly { readonly uid: number }[]): boolean =>
  new Set(targets.map((target) => target.uid)).size === targets.length;

export const ExpungeRequestSchema = z.object({
  uidValidity: z.number().int().min(1).max(IMAP_UID_MAX),
  targets: z
    .array(ExpungeTargetSchema)
    .max(MAX_EXPUNGE_TARGETS)
    .refine(hasDistinctUids, 'Expunge targets must have distinct UIDs'),
});
