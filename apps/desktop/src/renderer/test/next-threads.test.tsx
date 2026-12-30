// @vitest-environment jsdom
import type { ChatClient } from '@relay/client';
import { createDemoChatClient, demoChatIds } from '@relay/client/demo';
import {
  type ChatAttentionItem,
  type ChatEvent,
  type ChatMessage,
  chatMessageId,
  type MarkChatThreadReadInput,
} from '@relay/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useUiStore } from '../src/state/ui-store';
import { chatMessage, tsAt } from './support/chat-messages';
import { nextRegion, press, renderNext, resetNext, rowOf } from './support/render-next';

const conversationId = demoChatIds.general;
const at = (minutes: number) => new Date(Date.now() - minutes * 60_000);

const threadOf = (): readonly [ChatMessage, ChatMessage, ChatMessage] => {
  const threadTs = tsAt(at(50));
  const written = (minutes: number, text: string, patch: Partial<ChatMessage> = {}) => {
    const ts = tsAt(at(minutes));
    return chatMessage(at(minutes), {
      id: chatMessageId(conversationId, ts),
      conversationId,
      ts,
      text,
      ...patch,
    });
  };
  return [
    written(50, 'Začiatok vlákna', { ts: threadTs, replyCount: 2 }),
    written(9, 'Čo na to povieš?', { threadTs }),
    written(3, 'Posledná odpoveď', { threadTs }),
  ];
};

const threadClient = (isMention: boolean) => {
  const [root, waiting, last] = threadOf();
  const marks: MarkChatThreadReadInput[] = [];
  const listeners = new Set<(event: ChatEvent) => void>();
  const demo = createDemoChatClient();
  let items: ChatAttentionItem[] = [{ message: waiting, isMention }];
  const client: ChatClient = {
    ...demo,
    listAttention: () => Promise.resolve(items),
    getThread: () => Promise.resolve([root, waiting, last]),
    markThreadRead: (input) => {
      marks.push(input);
      items = [];
      listeners.forEach((listener) => {
        listener({ type: 'conversation.changed', conversationId });
      });
      return Promise.resolve();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      const stop = demo.subscribe(listener);
      return () => {
        listeners.delete(listener);
        stop();
      };
    },
  };
  return { client, marks, root, waiting, last, key: `thread:${conversationId}:${root.ts}` };
};

const pass = (ms: number) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

describe('threads in what is next', () => {
  beforeEach(() => {
    resetNext();
    vi.spyOn(document, 'hasFocus').mockReturnValue(true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetNext();
  });

  it.each([
    [true, 'Zmienka vo vlákne'],
    [false, 'Odpoveď vo vlákne'],
  ])('names a waiting reply (mention: %s)', async (isMention, label) => {
    const { client, key } = threadClient(isMention);
    renderNext({ chat: client });

    await waitFor(() => {
      expect(rowOf(key)?.textContent).toContain(label);
    });
    expect(rowOf(key)?.textContent).toContain('Čo na to povieš?');
    expect(screen.getByRole('button', { name: /^Na rade/ }).textContent).toBe('Na rade1');
  });

  it('does not take the preview for reading', async () => {
    const { client, key, marks } = threadClient(true);
    renderNext({ chat: client });
    await waitFor(() => {
      expect(rowOf(key)).toBeDefined();
    });
    fireEvent.click(rowOf(key) ?? document.body);
    const panel = within(screen.getByRole('complementary', { name: 'Pravý panel' }));
    expect(await panel.findByText('Posledná odpoveď')).toBeDefined();
    await pass(1_300);

    expect(marks).toEqual([]);
    expect(rowOf(key)).toBeDefined();
  });

  it('opens the thread at the reply and drops the row once it was seen', async () => {
    const { client, key, marks, root, waiting, last } = threadClient(true);
    renderNext({ chat: client });
    await waitFor(() => {
      expect(rowOf(key)).toBeDefined();
    });
    fireEvent.click(rowOf(key) ?? document.body);
    press('Enter');

    const thread = await screen.findByRole('complementary', { name: 'Vlákno' });
    const feed = await within(thread).findByRole('feed', { name: 'Správy vo vlákne' });
    const row = (await within(feed).findByText(waiting.text)).closest('article');
    await waitFor(() => {
      expect(document.activeElement).toBe(row);
    });
    expect(useUiStore.getState().folder).toEqual({ kind: 'chatConversation', conversationId });
    await waitFor(
      () => {
        expect(marks).toEqual([{ conversationId, threadTs: root.ts, ts: last.ts }]);
      },
      { timeout: 3_000 },
    );

    fireEvent.click(screen.getByRole('button', { name: /^Na rade/ }));
    await waitFor(() => {
      expect(nextRegion().queryAllByRole('option').length).toBeGreaterThan(0);
    });
    expect(rowOf(key)).toBeUndefined();
    expect(screen.getByRole('button', { name: /^Na rade/ }).textContent).toBe('Na rade');
  });
});
