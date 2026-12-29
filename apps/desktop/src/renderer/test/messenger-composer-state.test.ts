import { MailClientError } from '@relay/client';
import type { SendChatMessageInput, SendChatMessageResult } from '@relay/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  resendUncertain,
  submitComposer,
} from '../src/features/messenger/composer/deliver-message';
import { insertEmoji } from '../src/features/messenger/composer/insert-emoji';
import {
  type ComposerTarget,
  composerOf,
  patchComposer,
  resetComposers,
} from '../src/features/messenger/state/composer-store';
import { chatMessage, CONVERSATION_ID } from './support/chat-messages';

const MAIN: ComposerTarget = { conversationId: CONVERSATION_ID, threadTs: null };
const THREAD: ComposerTarget = { ...MAIN, threadTs: '1766998800.000000' };
const SENT: SendChatMessageResult = {
  status: 'sent',
  message: chatMessage(new Date(2026, 11, 29, 9, 0)),
};

const recorder = (answers: readonly (() => Promise<SendChatMessageResult>)[]) => {
  const inputs: SendChatMessageInput[] = [];
  return {
    inputs,
    send: (input: SendChatMessageInput) => {
      const answer = answers[inputs.length];
      inputs.push(input);
      return answer === undefined ? Promise.resolve(SENT) : answer();
    },
  };
};

describe('message composer state', () => {
  beforeEach(resetComposers);

  it('keeps a separate draft for the conversation and for its thread', () => {
    patchComposer(MAIN, { text: 'do kanála' });
    patchComposer(THREAD, { text: 'do vlákna' });

    expect(composerOf(MAIN).text).toBe('do kanála');
    expect(composerOf(THREAD).text).toBe('do vlákna');
  });

  it('clears the draft after a confirmed send', async () => {
    const { send, inputs } = recorder([]);
    patchComposer(THREAD, { text: 'Hotovo', alsoInChannel: true });

    await submitComposer(send, THREAD);

    expect(inputs).toEqual([{ ...THREAD, text: 'Hotovo', alsoInChannel: true }]);
    expect(composerOf(THREAD)).toEqual({ text: '', alsoInChannel: false, send: { kind: 'idle' } });
  });

  it('never sends an uncertain message again on submit, only on an explicit resend', async () => {
    const { send, inputs } = recorder([() => Promise.resolve({ status: 'uncertain' })]);
    patchComposer(MAIN, { text: 'Raz' });

    await submitComposer(send, MAIN);
    await submitComposer(send, MAIN);

    expect(composerOf(MAIN)).toMatchObject({ text: 'Raz', send: { kind: 'uncertain' } });
    expect(inputs).toHaveLength(1);

    await resendUncertain(send, MAIN);

    expect(inputs).toHaveLength(2);
    expect(composerOf(MAIN).text).toBe('');
  });

  it('treats an error with uncertain delivery as an uncertain send', async () => {
    const error = new MailClientError({
      code: 'provider_error',
      message: 'Spojenie spadlo',
      delivery: 'uncertain',
    });
    const { send } = recorder([() => Promise.reject(error)]);
    patchComposer(MAIN, { text: 'Raz' });

    await submitComposer(send, MAIN);

    expect(composerOf(MAIN).send.kind).toBe('uncertain');
  });

  it('keeps the text and the reason after a rejected send', async () => {
    const error = new MailClientError({ code: 'forbidden', message: 'Kanál je archivovaný' });
    const { send } = recorder([() => Promise.reject(error)]);
    patchComposer(MAIN, { text: 'Raz' });

    await submitComposer(send, MAIN);

    expect(composerOf(MAIN)).toMatchObject({
      text: 'Raz',
      send: { kind: 'failed', message: 'Kanál je archivovaný' },
    });
  });

  it('does not send blank or too long text', async () => {
    const { send, inputs } = recorder([]);
    patchComposer(MAIN, { text: '  \n' });
    await submitComposer(send, MAIN);
    patchComposer(MAIN, { text: 'a'.repeat(12_001) });
    await submitComposer(send, MAIN);

    expect(inputs).toHaveLength(0);
  });

  it('inserts a standard emoji as a character and a custom one by name', () => {
    expect(insertEmoji('Super!', '+1', 5, 5, [])).toEqual({ text: 'Super👍!', caret: 7 });
    expect(insertEmoji('', 'nasa_ryba', 0, 0, []).text).toBe(':nasa_ryba:');
  });
});
