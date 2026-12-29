// @vitest-environment jsdom
import type { AiEventListener, MailClient } from '@relay/client';
import { createDemoMailClient } from '@relay/client/demo';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resetChat } from '../src/features/side/chat-store';
import { openAiPane, questionInput } from './support/chat-composer';
import { renderApp, resetStores } from './support/render-app';

const manualClient = (listeners: AiEventListener[]): MailClient => ({
  ...createDemoMailClient({ aiStepMs: 0 }),
  runAi: (_request, listener) => {
    listeners.push(listener);
    return () => undefined;
  },
});

const withHeights = (log: Element, heights: { content: number }) => {
  Object.defineProperty(log, 'scrollHeight', { configurable: true, get: () => heights.content });
  Object.defineProperty(log, 'clientHeight', { configurable: true, get: () => 200 });
};

const scrollTo = (log: Element, top: number) => {
  act(() => {
    log.scrollTop = top;
    fireEvent.scroll(log);
  });
};

describe('AI chat scrolling', () => {
  const listeners: AiEventListener[] = [];

  beforeEach(() => {
    resetStores();
    resetChat();
    listeners.length = 0;
    renderApp({ demo: () => manualClient(listeners) });
  });

  afterEach(() => {
    resetStores();
    resetChat();
  });

  const submit = (pane: HTMLElement, question: string) => {
    fireEvent.change(questionInput(pane), { target: { value: question } });
    act(() => {
      fireEvent.keyDown(questionInput(pane), { key: 'Enter' });
    });
  };

  const stream = (text: string) => {
    act(() => {
      listeners.at(-1)?.({ type: 'delta', text });
    });
  };

  it('follows a growing answer only while the user stays at the end', async () => {
    await screen.findByRole('tab', { name: /^AI/ });
    const pane = openAiPane();
    const log = pane.querySelector('.chat-log');
    expect(log).not.toBeNull();
    const heights = { content: 1_000 };
    withHeights(log as Element, heights);
    submit(pane, 'Prvá otázka');
    await waitFor(() => {
      expect(listeners).toHaveLength(1);
    });
    expect(log?.scrollTop).toBe(1_000);

    scrollTo(log as Element, 800);
    heights.content = 1_200;
    stream('Prvá časť. ');
    expect(log?.scrollTop).toBe(1_200);

    scrollTo(log as Element, 300);
    heights.content = 1_400;
    stream('Druhá časť. ');
    expect(log?.scrollTop).toBe(300);
    act(() => {
      listeners[0]?.({
        type: 'completed',
        output: { kind: 'chatAnswer', text: 'Hotovo.', references: [] },
      });
    });
    expect(log?.scrollTop).toBe(300);

    submit(pane, 'Druhá otázka');
    expect(log?.scrollTop).toBe(1_400);

    scrollTo(log as Element, 300);
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Zrušiť: Druhá otázka' }));
    });
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Skúsiť znova: Druhá otázka' }));
    });
    stream('Opakovaná odpoveď. ');
    expect(log?.scrollTop).toBe(300);
  });
});
