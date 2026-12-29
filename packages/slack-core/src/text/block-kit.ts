import { type ChatBlock, ChatHttpUrlSchema } from '@relay/shared/domain';
import { z } from 'zod';
import { textInline } from './inlines';
import { mrkdwnBlocks } from './mrkdwn-blocks';
import { richTextBlocks } from './rich-text-blocks';
import type { SlackLabels } from './slack-labels';

const TextObjectSchema = z.object({ type: z.string(), text: z.string() });
const text = TextObjectSchema.nullish().catch(null);

const BlockSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('rich_text'), elements: z.array(z.unknown()) }),
  z.object({
    type: z.literal('section'),
    text,
    fields: z.array(TextObjectSchema).nullish().catch(null),
  }),
  z.object({ type: z.literal('context'), elements: z.array(z.unknown()) }),
  z.object({ type: z.literal('header'), text }),
  z.object({
    type: z.literal('image'),
    image_url: z.string().nullish(),
    alt_text: z.string().nullish(),
  }),
  z.object({ type: z.literal('markdown'), text: z.string() }),
  z.object({ type: z.literal('divider') }),
  z.object({ type: z.literal('actions') }),
]);

type TextObject = z.output<typeof TextObjectSchema>;

const textObjectBlocks = (
  object: TextObject | null | undefined,
  labels: SlackLabels,
): ChatBlock[] => {
  if (object === null || object === undefined || object.text.trim() === '') {
    return [];
  }
  if (object.type === 'mrkdwn') {
    return mrkdwnBlocks(object.text, labels);
  }
  return [{ type: 'paragraph', content: [textInline(object.text)] }];
};

export const imageBlocks = (
  url: string | null | undefined,
  alt: string | null | undefined,
): ChatBlock[] => {
  const parsed = ChatHttpUrlSchema.safeParse(url);
  return parsed.success ? [{ type: 'image', url: parsed.data, alt: alt ?? '' }] : [];
};

const contextBlocks = (elements: readonly unknown[], labels: SlackLabels): ChatBlock[] =>
  elements.flatMap((element) => {
    const object = TextObjectSchema.safeParse(element);
    return object.success ? textObjectBlocks(object.data, labels) : [];
  });

const headerBlocks = (object: TextObject | null | undefined): ChatBlock[] => {
  if (object === null || object === undefined) {
    return [];
  }
  const content = textInline(object.text, {
    bold: true,
    italic: false,
    strike: false,
    code: false,
  });
  return [{ type: 'paragraph', content: [content] }];
};

const blockOf = (raw: unknown, labels: SlackLabels): ChatBlock[] | null => {
  const parsed = BlockSchema.safeParse(raw);
  if (!parsed.success) {
    return null;
  }
  const block = parsed.data;
  switch (block.type) {
    case 'rich_text':
      return richTextBlocks(block.elements, labels);
    case 'section':
      return [block.text, ...(block.fields ?? [])].flatMap((item) =>
        textObjectBlocks(item, labels),
      );
    case 'context':
      return contextBlocks(block.elements, labels);
    case 'header':
      return headerBlocks(block.text);
    case 'image':
      return imageBlocks(block.image_url, block.alt_text);
    case 'markdown':
      return [{ type: 'paragraph', content: [textInline(block.text)] }];
    case 'divider':
      return [{ type: 'divider' }];
    case 'actions':
      return [];
  }
};

export interface ParsedBlocks {
  readonly blocks: ChatBlock[];
  readonly complete: boolean;
}

export const blockKitBlocks = (raw: readonly unknown[], labels: SlackLabels): ParsedBlocks => {
  const parsed = raw.map((block) => blockOf(block, labels));
  return {
    blocks: parsed.flatMap((blocks) => blocks ?? []),
    complete: parsed.every((blocks) => blocks !== null),
  };
};
