import type { ChatBlock, ChatInline } from '@relay/shared/domain';
import { type MessageContent, messageBlocks } from './message-blocks';
import type { SlackLabels } from './slack-labels';

export interface MessageReferences {
  readonly memberIds: ReadonlySet<string>;
  readonly conversationIds: ReadonlySet<string>;
  readonly groupIds: ReadonlySet<string>;
  readonly broadcast: boolean;
}

class ReferenceRecorder implements SlackLabels {
  readonly memberIds = new Set<string>();
  readonly conversationIds = new Set<string>();
  readonly groupIds = new Set<string>();

  member(id: string): null {
    this.memberIds.add(id);
    return null;
  }

  conversation(id: string): null {
    this.conversationIds.add(id);
    return null;
  }

  group(id: string): null {
    this.groupIds.add(id);
    return null;
  }
}

const inlinesOf = (block: ChatBlock): readonly ChatInline[] => {
  if (block.type === 'paragraph' || block.type === 'quote') {
    return block.content;
  }
  return block.type === 'list' ? block.items.flat() : [];
};

export const messageReferences = (message: MessageContent): MessageReferences => {
  const recorder = new ReferenceRecorder();
  const blocks = messageBlocks(message, recorder);
  return {
    memberIds: recorder.memberIds,
    conversationIds: recorder.conversationIds,
    groupIds: recorder.groupIds,
    broadcast: blocks.flatMap(inlinesOf).some((inline) => inline.type === 'broadcast'),
  };
};

export const notifyingReferences = (message: MessageContent): MessageReferences =>
  messageReferences({ ...message, attachments: null });
