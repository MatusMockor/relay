// @vitest-environment jsdom
import { type AiRunRequest, ThreadIdSchema } from '@relay/shared';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resetChat } from '../src/features/side/chat-store';
import { CITATION_HIGHLIGHT } from '../src/features/side/citation/reveal-citation';
import {
  announceSelection,
  answeringClient,
  answers,
  installSelectionGeometry,
  selectRange,
  selectText,
  textOf,
} from './support/answer-selection';
import { ask, click, openAiPane, press, recordingClient } from './support/chat-composer';
import { renderApp, resetStores } from './support/render-app';

const toolbar = () => screen.queryByRole('group', { name: 'Označený text odpovede' });
const cite = () => {
  click(screen.getByRole('button', { name: /^Citovať/ }));
};
const askAside = () => {
  click(screen.getByRole('button', { name: /^Opýtať sa bokom/ }));
};

const answered = async (requests: AiRunRequest[], question = 'Čo dnes vybaviť?') => {
  await screen.findByRole('tab', { name: /^AI/ });
  const pane = openAiPane();
  const count = answers(pane).length;
  await ask(pane, question, requests);
  await waitFor(() => {
    expect(answers(pane)).toHaveLength(count + 1);
  });
  return pane;
};

const chatInput = (request: AiRunRequest | undefined) => {
  expect(request?.input.kind).toBe('chatAnswer');
  return request?.input.kind === 'chatAnswer' ? request.input : null;
};

describe('citing an AI answer', () => {
  const requests: AiRunRequest[] = [];
  let highlights: Map<string, Set<Range>>;

  const highlighted = () =>
    [...(highlights.get(CITATION_HIGHLIGHT) ?? [])].map((range) => range.toString());

  beforeEach(() => {
    resetStores();
    resetChat();
    requests.length = 0;
    highlights = installSelectionGeometry();
  });

  afterEach(() => {
    resetStores();
    resetChat();
  });

  it('cites the selected text, sends it and keeps focus and selection alone', async () => {
    renderApp({ demo: () => recordingClient(requests) });
    const pane = await answered(requests);
    const focused = document.activeElement;
    selectText(answers(pane)[0], 'ťa čaká');

    expect(toolbar()).not.toBeNull();
    expect(document.activeElement).toBe(focused);
    cite();

    expect(toolbar()).toBeNull();
    expect(document.getSelection()?.toString()).toBe('ťa čaká');
    expect(document.activeElement).toBe(focused);
    const chips = within(pane).getByRole('list', { name: 'Citácie k otázke' });
    expect(within(chips).getByRole('button', { name: 'Citácia: ťa čaká' })).toBeDefined();

    const input = chatInput(await ask(pane, 'Prečo dnes?', requests));
    expect(input?.quote).toEqual([
      { text: 'ťa čaká', before: 'Dnes ', after: expect.stringMatching(/^:\n1\. /) as string },
    ]);
    expect(input?.history).toHaveLength(2);
    expect(within(pane).queryByRole('list', { name: 'Citácie k otázke' })).toBeNull();

    const sent = within(pane).getByRole('group', { name: 'Citované v otázke' });
    click(within(sent).getByRole('button', { name: 'Citácia: ťa čaká' }));
    expect(highlighted()).toEqual(['ťa čaká']);
  });

  it('collects several citations up to the limit and removes one', async () => {
    renderApp({
      demo: () => answeringClient(requests, 'jeden dva tri štyri päť šesť'),
    });
    const pane = await answered(requests);
    ['jeden', 'dva', 'dva', 'tri', 'štyri', 'päť'].forEach((word) => {
      selectText(answers(pane)[0], word);
      cite();
    });
    const chips = within(pane).getByRole('list', { name: 'Citácie k otázke' });
    expect(within(chips).getAllByRole('listitem')).toHaveLength(5);

    selectText(answers(pane)[0], 'šesť');
    expect(screen.getByRole('button', { name: /^Citovať/ }).hasAttribute('disabled')).toBe(true);
    click(within(chips).getByRole('button', { name: 'Odstrániť citáciu: dva' }));

    const input = chatInput(await ask(pane, 'Čo to je?', requests));
    expect(input?.quote?.map((quote) => quote.text)).toEqual(['jeden', 'tri', 'štyri', 'päť']);
  });

  it('asks aside with only the quoted turn and leaves the conversation alone', async () => {
    renderApp({ demo: () => recordingClient(requests) });
    await answered(requests, 'Čo dnes vybaviť?');
    const pane = await answered(requests, 'Zhrň neprečítané');
    const first = textOf(answers(pane)[0]).textContent;
    selectText(answers(pane)[0], 'Dnes');
    askAside();
    const aside = within(pane).getByRole('region', { name: 'Otázka bokom' });
    const input = within(aside).getByRole('textbox', { name: 'Otázka bokom' });
    await waitFor(() => {
      expect(document.activeElement).toBe(input);
    });
    fireEvent.change(input, { target: { value: 'Prečo dnes?' } });
    press('Enter', { repeat: true });
    expect(input).toHaveProperty('value', 'Prečo dnes?');
    press('Enter');

    await waitFor(() => {
      expect(aside.querySelector('.ans-text')).not.toBeNull();
    });
    expect(chatInput(requests[2])).toMatchObject({
      question: 'Prečo dnes?',
      history: [
        { role: 'user', text: 'Čo dnes vybaviť?' },
        { role: 'assistant', text: first },
      ],
      quote: [{ text: 'Dnes', before: '' }],
    });
    expect(answers(pane)).toHaveLength(2);

    click(within(aside).getByRole('button', { name: 'Zavrieť otázku bokom' }));
    expect(within(pane).queryByRole('region', { name: 'Otázka bokom' })).toBeNull();
    const next = chatInput(await ask(pane, 'A ďalej?', requests));
    expect(next?.history.map((turn) => turn.text)).not.toContain('Prečo dnes?');
    expect(next).not.toHaveProperty('quote');
  });

  it('works from the keyboard without triggering the mail shortcuts', async () => {
    renderApp({ demo: () => recordingClient(requests) });
    const pane = await answered(requests);
    const answer = answers(pane)[0];
    act(() => {
      answer?.focus();
    });
    press('ArrowRight');
    press('ArrowRight', { shiftKey: true });
    announceSelection();
    expect(document.getSelection()?.toString()).toBe('Dnes ťa');

    press('Escape');
    expect(toolbar()).toBeNull();
    announceSelection();
    press('q');
    expect(within(pane).getByRole('button', { name: 'Citácia: Dnes ťa' })).toBeDefined();
    expect(document.activeElement).toBe(answer);

    press('ArrowDown');
    announceSelection();
    press('b');
    expect(within(pane).getByRole('region', { name: 'Otázka bokom' })).toBeDefined();
  });

  it('finds the cited text behind a thread link whose subject is longer than its marker', async () => {
    const text = 'Pozri [thread:t-1] a potom odpíš Jane.';
    renderApp({
      demo: () => answeringClient(requests, text, [ThreadIdSchema.parse('t-1')]),
    });
    const pane = await answered(requests);
    expect(textOf(answers(pane)[0]).textContent).toBe('Pozri Otvoriť vlákno a potom odpíš Jane.');
    selectText(answers(pane)[0], 'odpíš Jane');
    cite();
    click(within(pane).getByRole('button', { name: 'Citácia: odpíš Jane' }));

    expect(highlighted()).toEqual(['odpíš Jane']);
  });

  it('offers nothing for a question, for two answers or while the pointer is down', async () => {
    renderApp({ demo: () => recordingClient(requests) });
    await answered(requests);
    const pane = await answered(requests, 'Zhrň neprečítané');
    const [first, second] = answers(pane);
    const across = document.createRange();
    across.setStart(textOf(first), 0);
    across.setEnd(textOf(second), 1);
    selectRange(across);
    expect(toolbar()).toBeNull();

    const question = document.createRange();
    question.selectNodeContents(within(pane).getAllByText('Čo dnes vybaviť?')[0] ?? pane);
    selectRange(question);
    expect(toolbar()).toBeNull();

    act(() => {
      fireEvent.pointerDown(textOf(first));
    });
    selectText(first, 'Dnes');
    expect(toolbar()).toBeNull();
    act(() => {
      fireEvent.pointerUp(document);
    });
    expect(toolbar()).not.toBeNull();
  });
});
