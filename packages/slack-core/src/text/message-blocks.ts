import type { ChatBlock } from '@relay/shared/domain';
import type { SlackMessage } from '../api/slack-schemas';
import { attachmentBlocks } from './attachment-blocks';
import { blockKitBlocks } from './block-kit';
import { mrkdwnBlocks } from './mrkdwn-blocks';
import type { SlackLabels } from './slack-labels';

export type MessageContent = Pick<SlackMessage, 'text' | 'blocks' | 'attachments'>;

const bodyBlocks = (message: MessageContent, labels: SlackLabels): ChatBlock[] => {
  const text = message.text ?? '';
  const parsed = blockKitBlocks(message.blocks ?? [], labels);
  if (parsed.blocks.length > 0 && (parsed.complete || text === '')) {
    return parsed.blocks;
  }
  return mrkdwnBlocks(text, labels);
};

export const messageBlocks = (message: MessageContent, labels: SlackLabels): ChatBlock[] => [
  ...bodyBlocks(message, labels),
  ...attachmentBlocks(message.attachments ?? [], labels),
];
