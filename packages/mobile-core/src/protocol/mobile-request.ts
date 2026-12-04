import { AttachmentIdSchema, MessageIdSchema } from '@relay/shared/domain';
import { z } from 'zod';

const HEX_COLOR = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const FUNCTION_COLOR = /^(?:rgba?|hsla?)\(\s*[0-9.%\s,/+-]+\)$/i;
const NAMED_COLOR = /^[a-z]+$/i;

const isCssColor = (value: string): boolean =>
  HEX_COLOR.test(value) || FUNCTION_COLOR.test(value) || NAMED_COLOR.test(value);

const ColorSchema = z.string().min(1).max(64).refine(isCssColor);

export const MailPaletteSchema = z.object({
  scheme: z.enum(['light', 'dark']),
  background: ColorSchema,
  text: ColorSchema,
  link: ColorSchema,
  muted: ColorSchema,
  line: ColorSchema,
});

export const InlinePartSchema = z.object({
  attachmentId: AttachmentIdSchema,
  contentId: z.string().min(1).max(998),
  contentType: z.string().min(1).max(255),
});
export type InlinePart = z.infer<typeof InlinePartSchema>;

export const MailPageRequestSchema = z.object({
  kind: z.literal('mail.page'),
  messageId: MessageIdSchema,
  allowRemote: z.boolean(),
  palette: MailPaletteSchema,
  inlineParts: z.array(InlinePartSchema).max(50),
});
export type MailPageRequest = z.infer<typeof MailPageRequestSchema>;

export const MobileRequestSchema = z.discriminatedUnion('kind', [MailPageRequestSchema]);
export type MobileRequest = z.infer<typeof MobileRequestSchema>;
