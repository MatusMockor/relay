import { z } from 'zod';

export interface StructureNode {
  readonly part?: string | undefined;
  readonly type: string;
  readonly parameters?: Readonly<Record<string, string>> | undefined;
  readonly encoding?: string | undefined;
  readonly size?: number | undefined;
  readonly disposition?: string | undefined;
  readonly dispositionParameters?: Readonly<Record<string, string>> | undefined;
  readonly childNodes?: readonly StructureNode[] | undefined;
}

const ParametersSchema = z.record(z.string(), z.string()).optional();

const StructureNodeSchema: z.ZodType<StructureNode> = z.lazy(() =>
  z.object({
    part: z.string().optional(),
    type: z.string(),
    parameters: ParametersSchema,
    encoding: z.string().optional(),
    size: z.number().int().nonnegative().optional(),
    disposition: z.string().optional(),
    dispositionParameters: ParametersSchema,
    childNodes: z.array(StructureNodeSchema).optional(),
  }),
);

const TOKEN = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;
const MEDIA_TYPE = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+\/[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;
const PRINTABLE_ASCII = /^[\x20-\x7e]*$/;

const SafeParametersSchema = z.record(z.string(), z.string().regex(PRINTABLE_ASCII)).optional();

const DisplayNodeSchema: z.ZodType<StructureNode> = z.lazy(() =>
  z.object({
    part: z.string().optional(),
    type: z.string().regex(MEDIA_TYPE),
    parameters: SafeParametersSchema,
    encoding: z.string().regex(TOKEN).optional(),
    size: z.number().int().nonnegative().optional(),
    disposition: z.string().optional(),
    dispositionParameters: ParametersSchema,
    childNodes: z.array(DisplayNodeSchema).optional(),
  }),
);

export const safeDisplayStructure = (structure: StructureNode): StructureNode | null => {
  const parsed = DisplayNodeSchema.safeParse(structure);
  return parsed.success ? parsed.data : null;
};

export const BodyHeadSchema = z.object({
  uid: z.number().int().positive(),
  size: z.number().int().nonnegative(),
  bodyStructure: StructureNodeSchema,
  envelope: z.object({ messageId: z.string().optional() }).optional(),
});
export type BodyHead = z.infer<typeof BodyHeadSchema>;

const SectionSchema = z.instanceof(Buffer).nullable().optional();

export const SectionsSchema = z.object({
  uid: z.number().int().positive(),
  headers: SectionSchema,
  bodyParts: z.map(z.string(), z.unknown()).optional(),
});
export type Sections = z.infer<typeof SectionsSchema>;

export const SourceSchema = z.object({
  uid: z.number().int().positive(),
  source: z.instanceof(Buffer),
});

export const sectionOf = (sections: Sections, key: string): Buffer | null => {
  const value = sections.bodyParts?.get(key.toLowerCase());
  return value instanceof Buffer ? value : null;
};
