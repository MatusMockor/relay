import { attachmentReadLimit } from '@relay/engine';
import { AttachmentIdSchema, MessageIdSchema } from '@relay/shared/domain';
import { z } from 'zod';
import { MailPageResultSchema } from '../mail/mail-page-result';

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

export const ATTACHMENT_OPEN_LIMIT_BYTES = 25_000_000;
export const ATTACHMENT_OPEN_SOURCE_LIMIT_BYTES = attachmentReadLimit(
  ATTACHMENT_OPEN_LIMIT_BYTES,
).maxSourceBytes;

const ATTACHMENT_FOLDER = /^[a-z0-9-]{8,64}$/;
const DOT_SEGMENTS: ReadonlySet<string> = new Set(['.', '..']);

const isFileSegment = (value: string): boolean =>
  value.length > 0 &&
  value.length <= 255 &&
  !DOT_SEGMENTS.has(value) &&
  !/[/\\]/.test(value) &&
  !value.includes('\u0000');

const isAttachmentPath = (value: string): boolean => {
  const [folder = '', file = '', ...rest] = value.split('/');
  return rest.length === 0 && ATTACHMENT_FOLDER.test(folder) && isFileSegment(file);
};

export const attachmentFolderOf = (relativePath: string): string =>
  relativePath.split('/')[0] ?? '';

export const AttachmentFileRequestSchema = z.object({
  kind: z.literal('attachment.file'),
  attachmentId: AttachmentIdSchema,
  maxBytes: z.number().int().positive().max(ATTACHMENT_OPEN_LIMIT_BYTES),
  folder: z.string().regex(ATTACHMENT_FOLDER),
});
export type AttachmentFileRequest = z.infer<typeof AttachmentFileRequestSchema>;

export const AttachmentSweepRequestSchema = z.object({ kind: z.literal('attachment.sweep') });
export type AttachmentSweepRequest = z.infer<typeof AttachmentSweepRequestSchema>;

export const MobileRequestSchema = z.discriminatedUnion('kind', [
  MailPageRequestSchema,
  AttachmentFileRequestSchema,
  AttachmentSweepRequestSchema,
]);
export type MobileRequest = z.infer<typeof MobileRequestSchema>;
export type MobileRequestKind = MobileRequest['kind'];
export type MobileRequestOf<Kind extends MobileRequestKind> = Extract<
  MobileRequest,
  { kind: Kind }
>;

export const WrittenAttachmentFileSchema = z.object({
  status: z.literal('written'),
  relativePath: z.string().refine(isAttachmentPath),
  filename: z.string().refine(isFileSegment),
  contentType: z.string().min(1).max(255),
  size: z.number().int().nonnegative(),
});
export type WrittenAttachmentFile = z.infer<typeof WrittenAttachmentFileSchema>;

export const AttachmentLimitScopeSchema = z.enum(['content', 'source']);
export type AttachmentLimitScope = z.infer<typeof AttachmentLimitScopeSchema>;

const tooLargeOf = <Scope extends AttachmentLimitScope>(scope: Scope, maxBytes: number) =>
  z.object({
    status: z.literal('too_large'),
    limitBytes: z.number().int().positive().max(maxBytes),
    scope: z.literal(scope),
  });

export const AttachmentFileResultSchema = z.union([
  WrittenAttachmentFileSchema,
  tooLargeOf('content', ATTACHMENT_OPEN_LIMIT_BYTES),
  tooLargeOf('source', ATTACHMENT_OPEN_SOURCE_LIMIT_BYTES),
]);
export type AttachmentFileResult = z.infer<typeof AttachmentFileResultSchema>;

export const AttachmentSweepResultSchema = z.object({ removed: z.number().int().nonnegative() });
export type AttachmentSweepResult = z.infer<typeof AttachmentSweepResultSchema>;

export const MOBILE_RESULT_SCHEMAS = {
  'mail.page': MailPageResultSchema,
  'attachment.file': AttachmentFileResultSchema,
  'attachment.sweep': AttachmentSweepResultSchema,
} as const satisfies Record<MobileRequestKind, z.ZodType>;

export type MobileResultOf<Kind extends MobileRequestKind> = z.infer<
  (typeof MOBILE_RESULT_SCHEMAS)[Kind]
>;
export type MobileResult = MobileResultOf<MobileRequestKind>;
