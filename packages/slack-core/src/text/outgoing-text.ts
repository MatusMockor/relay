import { type ChatReference, chatReferenceToken, chatTextParts } from '@relay/shared/domain';
import { escapeText } from './slack-entities';

const MEMBER_ID = /^[UW][A-Z0-9]{2,}$/;
const CONVERSATION_ID = /^[CG][A-Z0-9]{2,}$/;

const isSlackReference = (reference: ChatReference): boolean => {
  switch (reference.type) {
    case 'member':
      return MEMBER_ID.test(reference.memberId);
    case 'conversation':
      return CONVERSATION_ID.test(reference.externalId);
    case 'broadcast':
      return true;
  }
};

const referenceText = (reference: ChatReference): string => {
  const token = chatReferenceToken(reference);
  return isSlackReference(reference) ? token : escapeText(token);
};

export const outgoingText = (text: string): string =>
  chatTextParts(text)
    .map((part) => (part.type === 'text' ? escapeText(part.text) : referenceText(part)))
    .join('');
