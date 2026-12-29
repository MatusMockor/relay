import { describeError, isChatDeliveryUncertain } from '@relay/client';
import {
  MAX_CHAT_TEXT_LENGTH,
  type SendChatMessageInput,
  type SendChatMessageResult,
} from '@relay/shared';
import { type MentionText, outgoingText } from '../mentions/mention-text';
import {
  clearComposer,
  composerOf,
  type ComposerState,
  type ComposerTarget,
  patchComposer,
  type SendState,
} from '../state/composer-store';

export type SendChatMessage = (input: SendChatMessageInput) => Promise<SendChatMessageResult>;

export const isTooLong = (value: MentionText): boolean =>
  outgoingText(value).length > MAX_CHAT_TEXT_LENGTH;

const isSendable = (state: ComposerState): boolean => state.text.trim() !== '' && !isTooLong(state);

export const canSubmit = (state: ComposerState): boolean =>
  isSendable(state) && (state.send.kind === 'idle' || state.send.kind === 'failed');

const attempt = async (
  send: SendChatMessage,
  input: SendChatMessageInput,
): Promise<SendState | null> => {
  try {
    const result = await send(input);
    return result.status === 'sent' ? null : { kind: 'uncertain' };
  } catch (error) {
    return isChatDeliveryUncertain(error)
      ? { kind: 'uncertain' }
      : { kind: 'failed', message: describeError(error) };
  }
};

const deliver = async (send: SendChatMessage, target: ComposerTarget): Promise<void> => {
  const state = composerOf(target);
  const { alsoInChannel } = state;
  const sending: SendState = { kind: 'sending' };
  patchComposer(target, { send: sending });
  const problem = await attempt(send, { ...target, text: outgoingText(state), alsoInChannel });
  if (composerOf(target).send !== sending) {
    return;
  }
  if (problem === null) {
    clearComposer(target);
    return;
  }
  patchComposer(target, { send: problem });
};

export const submitComposer = async (
  send: SendChatMessage,
  target: ComposerTarget,
): Promise<void> => {
  if (!canSubmit(composerOf(target))) {
    return;
  }
  await deliver(send, target);
};

export const resendUncertain = async (
  send: SendChatMessage,
  target: ComposerTarget,
): Promise<void> => {
  const state = composerOf(target);
  if (state.send.kind !== 'uncertain' || !isSendable(state)) {
    return;
  }
  await deliver(send, target);
};
