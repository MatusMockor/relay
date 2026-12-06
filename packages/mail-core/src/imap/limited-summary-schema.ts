import type { FetchMessageObject } from 'imapflow';
import { z } from 'zod';

interface SummaryNode {
  readonly type: string;
  readonly childNodes?: readonly SummaryNode[] | undefined;
}

const MEDIA_TYPE = /^[^/]+\/[^/]+$/;
const MULTIPART = 'multipart/';

const ParametersSchema = z.record(z.string(), z.string()).optional();

const SummaryNodeSchema: z.ZodType<SummaryNode> = z.lazy(() =>
  z
    .object({
      part: z.string().optional(),
      type: z.string().regex(MEDIA_TYPE),
      parameters: ParametersSchema,
      encoding: z.string().optional(),
      size: z.number().int().nonnegative().optional(),
      id: z.string().optional(),
      disposition: z.string().optional(),
      dispositionParameters: ParametersSchema,
      childNodes: z.array(SummaryNodeSchema).optional(),
    })
    .refine((node) => !node.type.startsWith(MULTIPART) || (node.childNodes?.length ?? 0) > 0),
);

const InternalDateSchema = z
  .union([z.date(), z.string().min(1)])
  .refine((value) => !Number.isNaN(new Date(value).getTime()));

const LimitedSummarySchema = z.object({
  uid: z.number().int().positive(),
  flags: z.instanceof(Set),
  internalDate: InternalDateSchema,
  size: z.number().int().nonnegative(),
  bodyStructure: SummaryNodeSchema,
  headers: z.instanceof(Buffer).refine((headers) => headers.length > 0),
});

export const completeLimitedSummary = (message: FetchMessageObject): boolean =>
  LimitedSummarySchema.safeParse(message).success;
