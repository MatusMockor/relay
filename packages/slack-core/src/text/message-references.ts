import { z } from 'zod';
import type { SlackMessage } from '../api/slack-schemas';
import { readElement } from './rich-text-elements';

export interface MessageReferences {
  readonly memberIds: ReadonlySet<string>;
  readonly conversationIds: ReadonlySet<string>;
  readonly groupIds: ReadonlySet<string>;
  readonly broadcast: boolean;
}

const REFERENCE =
  /<(?:@([UW][A-Z0-9]+)|#([CGD][A-Z0-9]+)|!subteam\^(S[A-Z0-9]+)|!(here|channel|everyone))(?:\|[^<>]*)?>/g;

const NestedSchema = z.object({ elements: z.array(z.unknown()) });
const MrkdwnSchema = z.object({
  text: z.object({ type: z.literal('mrkdwn'), text: z.string() }),
});
const MAX_DEPTH = 6;

class ReferenceCollector implements MessageReferences {
  readonly memberIds = new Set<string>();
  readonly conversationIds = new Set<string>();
  readonly groupIds = new Set<string>();
  broadcast = false;

  addText(text: string): void {
    for (const [, member, conversation, group, broadcast] of text.matchAll(REFERENCE)) {
      this.add(member, conversation, group, broadcast !== undefined);
    }
  }

  addBlock(raw: unknown, depth = 0): void {
    const mrkdwn = MrkdwnSchema.safeParse(raw);
    if (mrkdwn.success) {
      this.addText(mrkdwn.data.text.text);
      return;
    }
    const nested = NestedSchema.safeParse(raw);
    if (nested.success && depth < MAX_DEPTH) {
      for (const element of nested.data.elements) {
        this.addBlock(element, depth + 1);
      }
      return;
    }
    const element = readElement(raw);
    if (element?.type === 'user') {
      this.memberIds.add(element.user_id);
    }
    if (element?.type === 'channel') {
      this.conversationIds.add(element.channel_id);
    }
    if (element?.type === 'usergroup') {
      this.groupIds.add(element.usergroup_id);
    }
    if (element?.type === 'broadcast') {
      this.broadcast = true;
    }
  }

  private add(
    member: string | undefined,
    conversation: string | undefined,
    group: string | undefined,
    broadcast: boolean,
  ): void {
    if (member !== undefined) {
      this.memberIds.add(member);
    }
    if (conversation !== undefined) {
      this.conversationIds.add(conversation);
    }
    if (group !== undefined) {
      this.groupIds.add(group);
    }
    this.broadcast ||= broadcast;
  }
}

export const messageReferences = (
  message: Pick<SlackMessage, 'text' | 'blocks'>,
): MessageReferences => {
  const collector = new ReferenceCollector();
  collector.addText(message.text ?? '');
  for (const block of message.blocks ?? []) {
    collector.addBlock(block);
  }
  return collector;
};
