import { describeError, MailClientError } from '@relay/client';
import {
  MAX_CHAT_TEXT_LENGTH,
  type SendChatMessageInput,
  type SendChatMessageResult,
} from '@relay/shared';
import {
  clearComposer,
  composerOf,
  type ComposerState,
  type ComposerTarget,
  patchComposer,
} from '../state/composer-store';

export type SendChatMessage = (input: SendChatMessageInput) => Promise<SendChatMessageResult>;

const isUncertain = (error: unknown): boolean =>
  error instanceof MailClientError && error.delivery === 'uncertain';

export const isTooLong = (text: string): boolean => text.length > MAX_CHAT_TEXT_LENGTH;

const isSendable = ({ text }: ComposerState): boolean => text.trim() !== '' && !isTooLong(text);

export const canSubmit = (state: ComposerState): boolean =>
  isSendable(state) && (state.send.kind === 'idle' || state.send.kind === 'failed');

const deliver = async (send: SendChatMessage, target: ComposerTarget): Promise<void> => {
  const { text, alsoInChannel } = composerOf(target);
  patchComposer(target, { send: { kind: 'sending' } });
  try {
    const result = await send({ ...target, text, alsoInChannel });
    if (result.status === 'uncertain') {
      patchComposer(target, { send: { kind: 'uncertain' } });
      return;
    }
    clearComposer(target);
  } catch (error) {
    patchComposer(target, {
      send: isUncertain(error)
        ? { kind: 'uncertain' }
        : { kind: 'failed', message: describeError(error) },
    });
  }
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
