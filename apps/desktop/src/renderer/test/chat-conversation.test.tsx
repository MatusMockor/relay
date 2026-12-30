// @vitest-environment jsdom
import { demoChatIds } from '@relay/client/demo';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setUi, useUiStore } from '../src/state/ui-store';
import { answers, installSelectionGeometry, selectText, textOf } from './support/answer-selection';
import { click, openAiPane, questionInput } from './support/chat-composer';
import {
  answerRun,
  chatInputOf,
  emit,
  failRun,
  manualAiClient,
  type ManualRun,
} from './support/manual-ai';
import { resetStores } from './support/render-app';
import { renderSources } from './support/source-app';

describe('AI conversation in the side panel', () => {
  const runs: ManualRun[] = [];

  const start = async (chat = false) => {
    await renderSources({ demo: () => manualAiClient(runs), hiddenSources: chat ? [] : ['slack'] });
    return openAiPane();
  };

  const submit = (pane: HTMLElement, question: string) => {
    fireEvent.change(questionInput(pane), { target: { value: question } });
    act(() => {
      fireEvent.keyDown(questionInput(pane), { key: 'Enter' });
    });
    return runs.at(-1);
  };

  const exchange = (pane: HTMLElement, question: string, answer: string) => {
    answerRun(submit(pane, question), answer);
  };

  const turnNames = (pane: HTMLElement) =>
    within(pane)
      .queryAllByRole('group', { name: /^Otázka: / })
      .map((turn) => turn.getAttribute('aria-label'));

  const turnOf = (pane: HTMLElement, question: string) =>
    within(pane).getByRole('group', { name: `Otázka: ${question}` });

  const button = (scope: HTMLElement, name: string | RegExp) =>
    within(scope).getByRole<HTMLButtonElement>('button', { name });

  const openFirstThread = async () => {
    const list = await screen.findByRole('listbox', { name: 'Konverzácie' });
    click(within(list).getAllByRole('option')[0] ?? list);
    await waitFor(() => {
      expect(useUiStore.getState().openThreadId).not.toBeNull();
    });
    return useUiStore.getState().openThreadId;
  };

  const leave = () => {
    act(() => {
      setUi({ openThreadId: null, openConversationId: null });
    });
  };

  beforeEach(() => {
    resetStores();
    runs.length = 0;
    installSelectionGeometry();
  });

  afterEach(resetStores);

  it('keeps every answer and quotes an older one together with the history', async () => {
    const pane = await start();
    exchange(pane, 'Čo je nové?', 'Faktúra je splatná v piatok.');
    exchange(pane, 'A čo ešte?', 'Jana čaká na podpis.');
    expect(turnNames(pane)).toEqual(['Otázka: Čo je nové?', 'Otázka: A čo ešte?']);

    selectText(answers(pane)[0], 'v piatok');
    click(button(pane, /^Citovať/));
    exchange(pane, 'Prečo vtedy?', 'Taká je zmluva.');

    expect(chatInputOf(runs[2]?.request)).toMatchObject({
      quote: [{ text: 'v piatok', before: 'Faktúra je splatná ', after: '.' }],
      history: [
        { role: 'user', text: 'Čo je nové?' },
        { role: 'assistant', text: 'Faktúra je splatná v piatok.' },
        { role: 'user', text: 'A čo ešte?' },
        { role: 'assistant', text: 'Jana čaká na podpis.' },
      ],
    });
    expect(answers(pane).map((answer) => textOf(answer).textContent)).toEqual([
      'Faktúra je splatná v piatok.',
      'Jana čaká na podpis.',
      'Taká je zmluva.',
    ]);
    expect(button(turnOf(pane, 'Prečo vtedy?'), 'Citácia: v piatok')).toBeDefined();

    const next = chatInputOf(submit(pane, 'A potom?')?.request);
    expect(next).not.toHaveProperty('quote');
    expect(next?.history[4]).toMatchObject({
      text: 'Prečo vtedy?',
      quote: [{ text: 'v piatok' }],
    });
  });

  it('keeps the conversations of a thread, a chat and the mailbox apart', async () => {
    const pane = await start(true);
    await screen.findByRole('button', { name: /^Acme Digital/ });
    submit(pane, 'Čo dnes vybaviť?');
    const threadId = await openFirstThread();
    expect(turnNames(pane)).toEqual([]);

    exchange(pane, 'Zhrň vlákno', 'Ide o ponuku.');
    expect(chatInputOf(runs[1]?.request)).toMatchObject({ threadId, history: [] });
    answerRun(runs[0], 'Dnes nič.');
    expect(turnNames(pane)).toEqual(['Otázka: Zhrň vlákno']);

    act(() => {
      setUi({ openThreadId: null, openConversationId: demoChatIds.general });
    });
    click(screen.getByRole('button', { name: 'Spýtať sa AI' }));
    const chatPane = screen.getByRole('tabpanel', { name: 'AI' });
    expect(turnNames(chatPane)).toEqual([]);
    expect(
      within(chatPane).getByRole('group', { name: /^Kontext: Celá schránka · .*vseobecne$/ }),
    ).toBeDefined();
    fireEvent.change(questionInput(chatPane), { target: { value: 'Rozpísaná' } });

    leave();
    const mailPane = screen.getByRole('tabpanel', { name: 'AI' });
    expect(questionInput(mailPane)).toHaveProperty('value', '');
    expect(within(turnOf(mailPane, 'Čo dnes vybaviť?')).getByText('Dnes nič.')).toBeDefined();
    expect(within(mailPane).getByRole('group', { name: 'Kontext: Celá schránka' })).toBeDefined();
    const next = chatInputOf(submit(mailPane, 'A zajtra?')?.request);
    expect(next?.threadId).toBeNull();
    expect(next?.history.map((turn) => turn.text)).toEqual(['Čo dnes vybaviť?', 'Dnes nič.']);
  });

  it('drops the selection toolbar and citations of the previous context', async () => {
    const pane = await start();
    exchange(pane, 'Čo je nové?', 'Faktúra je splatná v piatok.');
    selectText(answers(pane)[0], 'Faktúra');
    click(button(pane, /^Citovať/));
    selectText(answers(pane)[0], 'v piatok');
    await openFirstThread();

    expect(screen.queryByRole('group', { name: 'Označený text odpovede' })).toBeNull();
    expect(within(pane).queryByRole('list', { name: 'Citácie k otázke' })).toBeNull();
    leave();
    expect(within(pane).getByRole('list', { name: 'Citácie k otázke' })).toBeDefined();
  });

  it('starts over, stops the running question and keeps the unsent text', async () => {
    const pane = await start();
    expect(within(pane).queryByRole('button', { name: 'Nový rozhovor' })).toBeNull();
    exchange(pane, 'Čo je nové?', 'Faktúra je splatná v piatok.');
    submit(pane, 'A čo ešte?');
    fireEvent.change(questionInput(pane), { target: { value: 'Iná téma' } });
    click(button(pane, 'Nový rozhovor'));

    expect(runs[1]?.stopped).toBe(true);
    answerRun(runs[1], 'Neskorá odpoveď');
    expect(turnNames(pane)).toEqual([]);
    expect(document.activeElement).toBe(questionInput(pane));
    expect(questionInput(pane)).toHaveProperty('value', 'Iná téma');
    expect(chatInputOf(submit(pane, 'Iná téma')?.request)?.history).toEqual([]);
  });

  it('cancels only the running question and repeats it in its place', async () => {
    const pane = await start();
    exchange(pane, 'Čo je nové?', 'Faktúra je splatná v piatok.');
    const cancelled = submit(pane, 'A čo ešte?');
    emit(cancelled, { type: 'delta', text: 'Jana ' });
    button(pane, 'Zrušiť: A čo ešte?').focus();
    click(button(pane, 'Zrušiť: A čo ešte?'));

    expect(cancelled?.stopped).toBe(true);
    answerRun(cancelled, 'Neskorá odpoveď');
    expect(within(turnOf(pane, 'A čo ešte?')).getByText('Zrušené')).toBeDefined();
    expect(document.activeElement).toBe(button(pane, 'Skúsiť znova: A čo ešte?'));
    expect(answers(pane)).toHaveLength(1);

    const third = submit(pane, 'Kto čaká?');
    expect(chatInputOf(third?.request)?.history).toHaveLength(2);
    expect(button(pane, 'Skúsiť znova: A čo ešte?').disabled).toBe(true);
    answerRun(third, 'Peter.');
    click(button(pane, 'Skúsiť znova: A čo ešte?'));
    expect(runs[3]?.request.input).toEqual(cancelled?.request.input);
    answerRun(runs[3], 'Jana čaká na podpis.');
    expect(answers(pane).map((answer) => textOf(answer).textContent)).toEqual([
      'Faktúra je splatná v piatok.',
      'Jana čaká na podpis.',
      'Peter.',
    ]);
  });

  it('shows a failure at its question and leaves it out of the history', async () => {
    const pane = await start();
    failRun(submit(pane, 'Čo je nové?'), 'Claude sa nespustil');
    const next = submit(pane, 'Skús iné');

    expect(within(turnOf(pane, 'Čo je nové?')).getByText('Claude sa nespustil')).toBeDefined();
    expect(chatInputOf(next?.request)?.history).toEqual([]);
  });

  it('stacks follow-ups asked aside and sends them only there', async () => {
    const pane = await start();
    exchange(pane, 'Čo je nové?', 'Faktúra je splatná v piatok.');
    selectText(answers(pane)[0], 'v piatok');
    click(button(pane, /^Opýtať sa bokom/));
    const aside = within(pane).getByRole('region', { name: 'Otázka bokom' });
    const askAside = (question: string) => {
      const input = within(aside).getByRole('textbox', { name: 'Otázka bokom' });
      fireEvent.change(input, { target: { value: question } });
      act(() => {
        fireEvent.keyDown(input, { key: 'Enter' });
      });
      return runs.at(-1);
    };
    answerRun(askAside('Prečo vtedy?'), 'Taká je zmluva.');
    failRun(askAside('Dá sa posunúť?'), 'Claude sa nespustil');

    expect(turnNames(aside)).toEqual(['Otázka: Prečo vtedy?', 'Otázka: Dá sa posunúť?']);
    expect(within(aside).getByText('Taká je zmluva.')).toBeDefined();
    expect(chatInputOf(runs[2]?.request)).toMatchObject({
      quote: [{ text: 'v piatok' }],
      history: [
        { text: 'Čo je nové?' },
        { text: 'Faktúra je splatná v piatok.' },
        { text: 'Prečo vtedy?' },
        { text: 'Taká je zmluva.' },
      ],
    });
    click(button(aside, 'Skúsiť znova: Dá sa posunúť?'));
    answerRun(runs[3], 'Áno, o týždeň.');
    expect(within(aside).getByText('Áno, o týždeň.')).toBeDefined();
    expect(chatInputOf(submit(pane, 'A ďalej?')?.request)?.history).toHaveLength(2);
  });

  it('asks the question from the contact card in the open thread', async () => {
    const pane = await start();
    const threadId = await openFirstThread();
    click(screen.getByRole('tab', { name: /^Kontakt/ }));
    click(await screen.findByRole('button', { name: 'Opýtať sa AI' }));

    await waitFor(() => {
      expect(runs).toHaveLength(1);
    });
    expect(chatInputOf(runs[0]?.request)).toMatchObject({
      threadId,
      question: expect.stringMatching(/^Čo odo mňa chce /) as string,
    });
    expect(pane.isConnected).toBe(false);
  });
});
