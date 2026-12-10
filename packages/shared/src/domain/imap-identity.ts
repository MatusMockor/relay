import { z } from 'zod';

export const IMAP_UID_MAX = 4_294_967_295;

export const ImapUidSchema = z.number().int().min(1).max(IMAP_UID_MAX);

export const GmailMessageIdSchema = z.string().regex(/^[1-9]\d{0,19}$/);
