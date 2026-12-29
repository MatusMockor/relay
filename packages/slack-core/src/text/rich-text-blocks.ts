import type { ChatBlock, ChatInline } from '@relay/shared/domain';
import { z } from 'zod';
import { plainInlines } from './plain-text';
import { richTextInlines } from './rich-text-elements';
import type { SlackLabels } from './slack-labels';

const elements = z.array(z.unknown());

const ContainerSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('rich_text_section'), elements }),
  z.object({ type: z.literal('rich_text_quote'), elements }),
  z.object({ type: z.literal('rich_text_preformatted'), elements }),
  z.object({
    type: z.literal('rich_text_list'),
    elements,
    style: z.string().nullish(),
    indent: z.number().int().nonnegative().nullish().catch(null),
  }),
]);

export const RichTextContentSchema = z.object({ elements });

const trimLastBreak = (inlines: ChatInline[]): ChatInline[] => {
  const last = inlines.at(-1);
  if (last?.type !== 'text' || !last.text.endsWith('\n')) {
    return inlines;
  }
  const text = last.text.replace(/\n+$/, '');
  return text === '' ? inlines.slice(0, -1) : [...inlines.slice(0, -1), { ...last, text }];
};

const prose = (type: 'paragraph' | 'quote', inlines: ChatInline[]): ChatBlock[] => {
  const content = trimLastBreak(inlines);
  return content.length === 0 ? [] : [{ type, content }];
};

const containerBlocks = (raw: unknown, labels: SlackLabels): ChatBlock[] | null => {
  const parsed = ContainerSchema.safeParse(raw);
  if (!parsed.success) {
    return null;
  }
  const container = parsed.data;
  switch (container.type) {
    case 'rich_text_section':
      return prose('paragraph', richTextInlines(container.elements, labels));
    case 'rich_text_quote':
      return prose('quote', richTextInlines(container.elements, labels));
    case 'rich_text_preformatted':
      return [{ type: 'code', text: plainInlines(richTextInlines(container.elements, labels)) }];
    case 'rich_text_list':
      return [
        {
          type: 'list',
          ordered: container.style === 'ordered',
          indent: container.indent ?? 0,
          items: container.elements.map((item) => {
            const section = RichTextContentSchema.safeParse(item);
            return section.success ? richTextInlines(section.data.elements, labels) : [];
          }),
        },
      ];
  }
};

export const richTextBlocks = (
  containers: readonly unknown[],
  labels: SlackLabels,
): ChatBlock[] | null => {
  const blocks = containers.map((container) => containerBlocks(container, labels));
  return blocks.some((block) => block === null) ? null : blocks.flatMap((block) => block ?? []);
};
