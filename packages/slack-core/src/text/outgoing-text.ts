import { chatMention, splitChatOutgoingText } from '@relay/shared/domain';
import { escapeText } from './slack-entities';

const SLACK_MEMBER_ID = /^[UW][A-Z0-9]{2,}$/;

export const outgoingText = (text: string): string =>
  splitChatOutgoingText(text)
    .map((part) => {
      if (part.type === 'text') {
        return escapeText(part.text);
      }
      const mention = chatMention(part.memberId);
      return SLACK_MEMBER_ID.test(part.memberId) ? mention : escapeText(mention);
    })
    .join('');
