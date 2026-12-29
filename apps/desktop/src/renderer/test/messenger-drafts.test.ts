// @vitest-environment jsdom
import type { ChatReference, SendChatMessageResult } from '@relay/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { chatMessage, CONVERSATION_ID } from './support/chat-messages';

const MAIN = { conversationId: CONVERSATION_ID, threadTs: null };
const THREAD = { ...MAIN, threadTs: '1766998800.000000' };
const JANA: ChatReference = { type: 'member', memberId: 'U2' };
const DRAFT = {
  text: 'Ahoj @Jana',
  mentions: [{ start: 5, end: 10, reference: JANA }],
  alsoInChannel: true,
};
const SENT: SendChatMessageResult = {
  status: 'sent',
  message: chatMessage(new Date(2026, 11, 29, 9, 0)),
};

const startApp = async () => {
  vi.resetModules();
  const store = await import('../src/features/messenger/state/composer-store');
  const delivery = await import('../src/features/messenger/composer/deliver-message');
  return { ...store, ...delivery };
};

describe('message drafts after a restart', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('keep their text and mentions for the conversation and for its thread', async () => {
    const before = await startApp();
    before.patchComposer(MAIN, { text: 'do kanála' });
    before.patchComposer(THREAD, DRAFT);

    const after = await startApp();

    expect(after.composerOf(MAIN).text).toBe('do kanála');
    expect(after.composerOf(THREAD)).toEqual({ ...DRAFT, send: { kind: 'idle' } });
  });

  it('are gone after a confirmed send', async () => {
    const before = await startApp();
    before.patchComposer(MAIN, DRAFT);
    await before.submitComposer(() => Promise.resolve(SENT), MAIN);

    expect((await startApp()).composerOf(MAIN).text).toBe('');
  });

  it.each<[string, () => Promise<SendChatMessageResult>]>([
    ['an uncertain send', () => Promise.resolve({ status: 'uncertain' })],
    ['a send interrupted by the restart', () => new Promise(() => undefined)],
  ])('still ask before sending again after %s', async (_name, answer) => {
    const before = await startApp();
    before.patchComposer(MAIN, DRAFT);
    void before.submitComposer(answer, MAIN);
    await Promise.resolve();

    const after = await startApp();

    await vi.waitFor(() => {
      expect(after.composerOf(MAIN)).toEqual({ ...DRAFT, send: { kind: 'uncertain' } });
    });
    expect(after.canSubmit(after.composerOf(MAIN))).toBe(false);
  });

  it('are gone when their workspace was disconnected', async () => {
    const before = await startApp();
    before.patchComposer(MAIN, DRAFT);
    before.keepComposersOf([]);

    expect((await startApp()).composerOf(MAIN).text).toBe('');
  });

  it('survive a damaged neighbour', async () => {
    const before = await startApp();
    before.patchComposer(MAIN, { text: 'dobrý' });
    before.patchComposer(THREAD, {
      text: 'x',
      mentions: [{ start: 3, end: 9, reference: JANA }],
    });

    const after = await startApp();

    expect(after.composerOf(MAIN).text).toBe('dobrý');
    expect(after.composerOf(THREAD).text).toBe('');
  });
});
