import type { ChatBlock, ChatInline } from '@relay/shared/domain';
import { z } from 'zod';
import { blockKitBlocks, imageBlocks } from './block-kit';
import { linkInline, mergeText, PLAIN, textInline } from './inlines';
import { mrkdwnBlocks } from './mrkdwn-blocks';
import { mrkdwnInlines } from './mrkdwn-inlines';
import { decodeText } from './slack-entities';
import type { SlackLabels } from './slack-labels';

const text = z.string().nullish().catch(null);

const AttachmentSchema = z.object({
  pretext: text,
  title: text,
  title_link: text,
  text,
  fallback: text,
  image_url: text,
  blocks: z.array(z.unknown()).nullish().catch(null),
});

type Attachment = z.output<typeof AttachmentSchema>;

const titleInlines = (attachment: Attachment): ChatInline[] => {
  const title = decodeText(attachment.title ?? '');
  if (title === '') {
    return [];
  }
  const link = attachment.title_link ?? '';
  return [link === '' ? textInline(title, { ...PLAIN, bold: true }) : linkInline(link, title)];
};

const quoteBlocks = (attachment: Attachment, labels: SlackLabels): ChatBlock[] => {
  const title = titleInlines(attachment);
  const body = attachment.text ?? '';
  const content = mergeText([
    ...title,
    ...(title.length > 0 && body !== '' ? [textInline('\n')] : []),
    ...mrkdwnInlines(body, labels),
  ]);
  return content.length === 0 ? [] : [{ type: 'quote', content }];
};

const attachmentBlock = (raw: unknown, labels: SlackLabels): ChatBlock[] => {
  const parsed = AttachmentSchema.safeParse(raw);
  if (!parsed.success) {
    return [];
  }
  const attachment = parsed.data;
  const nested = blockKitBlocks(attachment.blocks ?? [], labels);
  if (nested.complete && nested.blocks.length > 0) {
    return nested.blocks;
  }
  const blocks = [
    ...mrkdwnBlocks(attachment.pretext ?? '', labels),
    ...quoteBlocks(attachment, labels),
    ...imageBlocks(attachment.image_url, attachment.title),
  ];
  return blocks.length > 0 ? blocks : mrkdwnBlocks(attachment.fallback ?? '', labels);
};

export const attachmentBlocks = (raw: readonly unknown[], labels: SlackLabels): ChatBlock[] =>
  raw.flatMap((attachment) => attachmentBlock(attachment, labels));
