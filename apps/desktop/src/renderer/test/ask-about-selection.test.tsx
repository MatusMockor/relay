// @vitest-environment jsdom
import { demoChatIds } from '@relay/client/demo';
import { type AiRunRequest, CHAT_QUOTE_LIMIT, CHAT_QUOTE_TEXT_MAX } from '@relay/shared';
import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setUi, useUiStore } from '../src/state/ui-store';
import { openThreadBySubject } from './features-support';
import { answeringClient, answers, installSelectionGeometry } from './support/answer-selection';
import { ask, click, openAiPane, press, questionInput } from './support/chat-composer';
import { chatInputOf } from './support/manual-ai';
import { resetStores } from './support/render-app';
import {
  askBar,
  markText,
  pressPointer,
  rangeFromTo,
  releasePointer,
  setSelection,
  withBody,
} from './support/source-selection';
import { renderSources } from './support/source-app';

const SUBJECT = 'Obed v piatok?';
const TEXT = 'Zmluva platí do konca roka. Prosím o podpis.\n\nCena je 1 200 eur. Ďakujem.';

const mailText = (): Element => {
  const text = document.querySelector('.msg .txt');
  expect(text).not.toBeNull();
  return text ?? document.body;
};

const askButton = () =>
  within(askBar() ?? document.body).getByRole('button', { name: /^Opýtať sa AI/ });

const chips = () =>
  screen.queryAllByRole('button', { name: /^Odstrániť citáciu/ }).map((button) => button.title);

const quotes = () =>
  screen
    .queryAllByLabelText(/^Citácia, /)
    .map((quote) => quote.querySelector('span')?.textContent ?? '');

describe('asking about text marked in a mail', () => {
  const requests: AiRunRequest[] = [];

  const start = async (text = TEXT) => {
    await renderSources({
      demo: () =>
        withBody(answeringClient(requests, 'Do konca roka.'), { textBody: text, htmlBody: null }),
    });
    await openThreadBySubject(SUBJECT);
    await waitFor(() => {
      expect(mailText().textContent).toContain(text.slice(0, 20));
    });
  };

  beforeEach(() => {
    resetStores();
    requests.length = 0;
    installSelectionGeometry();
  });

  afterEach(resetStores);

  it('attaches the text as a quote and sends it only with the question', async () => {
    await start();
    markText(mailText(), 'platí do konca roka');
    click(askButton());

    expect(askBar()).toBeNull();
    expect(quotes()).toEqual(['platí do konca roka']);
    const pane = screen.getByRole('tabpanel', { name: 'AI' });
    await waitFor(() => {
      expect(document.activeElement).toBe(questionInput(pane));
    });
    expect(requests).toEqual([]);

    const input = chatInputOf(await ask(pane, 'Dokedy platí?', requests));
    expect(input?.quote).toEqual([
      expect.objectContaining({
        text: 'platí do konca roka',
        before: expect.stringContaining('Zmluva') as string,
        after: expect.stringContaining('Prosím') as string,
        source: expect.objectContaining({ kind: 'mail', subject: SUBJECT }) as object,
      }),
    ]);
    await waitFor(() => {
      expect(answers(pane)).toHaveLength(1);
    });
    expect(chips()).toEqual([]);
  });

  it('waits for the end of the marking and leaves the selection alone', async () => {
    await start();
    const root = mailText();
    pressPointer(document);
    setSelection(rangeFromTo(root, 'Zmluva', root, 'eur'));
    expect(askBar()).toBeNull();
    releasePointer(document);

    expect(askBar()).not.toBeNull();
    expect(document.getSelection()?.toString()).toContain('Zmluva platí');
    expect(useUiStore.getState().rightTab).not.toBe('ai');
  });

  it('hides on Escape and on a click elsewhere, and stays hidden', async () => {
    await start();
    markText(mailText(), 'Zmluva');
    press('Escape');
    expect(askBar()).toBeNull();
    expect(useUiStore.getState().openThreadId).not.toBeNull();

    markText(mailText(), 'Prosím');
    pressPointer(document);
    releasePointer(document);
    expect(askBar()).toBeNull();
  });

  it('works from the keyboard, collects several quotes and removes them', async () => {
    await start();
    markText(mailText(), 'Zmluva');
    press('q');
    markText(mailText(), 'Cena je 1 200 eur');
    act(() => {
      (document.activeElement as HTMLElement | null)?.blur();
    });
    press('q');
    expect(quotes()).toEqual(['Zmluva', 'Cena je 1 200 eur']);

    click(screen.getByRole('button', { name: 'Odstrániť citáciu: Zmluva' }));
    expect(quotes()).toEqual(['Cena je 1 200 eur']);
    expect(requests).toEqual([]);
  });

  it('explains the limits instead of offering the question', async () => {
    await start(`${TEXT} ${'a'.repeat(CHAT_QUOTE_TEXT_MAX + 1)}`);
    markText(mailText(), 'a'.repeat(CHAT_QUOTE_TEXT_MAX + 1));
    expect(within(askBar() ?? document.body).getByRole('status').textContent).toMatch(
      /^Označ najviac 16\s000 znakov$/,
    );
    press('q');
    expect(quotes()).toEqual([]);

    ['Zmluva', 'platí', 'konca', 'roka', 'Prosím'].forEach((word) => {
      markText(mailText(), word);
      click(askButton());
    });
    expect(quotes()).toHaveLength(CHAT_QUOTE_LIMIT);
    markText(mailText(), 'Cena');
    expect(askBar()?.textContent).toBe('Najviac 5 citácií v jednej otázke');
  });
});

describe('asking about text marked in Slack', () => {
  const requests: AiRunRequest[] = [];

  const messages = async (): Promise<[Element, Element]> => {
    const feed = await screen.findByRole('feed', { name: 'Správy' });
    await waitFor(() => {
      expect(feed.querySelectorAll('.cm-body').length).toBeGreaterThan(1);
    });
    const [first, second] = [...feed.querySelectorAll('.cm-body')];
    return [first ?? feed, second ?? feed];
  };

  const words = (body: Element): string => body.textContent.slice(0, 12).trim();

  beforeEach(async () => {
    resetStores();
    requests.length = 0;
    installSelectionGeometry();
    await renderSources({
      demo: () => answeringClient(requests, 'Jasné.'),
      features: { chat: true },
    });
    act(() => {
      setUi({ openThreadId: null, openConversationId: demoChatIds.general });
    });
  });

  afterEach(resetStores);

  it('quotes the message with its conversation', async () => {
    const [body] = await messages();
    const [node] = body.querySelectorAll('p');
    const text = words(node ?? body);
    markText(body, text);
    click(askButton());
    const pane = openAiPane();

    expect(quotes()).toEqual([text]);
    expect(requests).toEqual([]);
    const input = chatInputOf(await ask(pane, 'Čo to znamená?', requests));
    expect(input?.quote?.[0]).toMatchObject({
      text,
      source: { kind: 'chat', conversationId: demoChatIds.general },
    });
  });

  it('offers nothing for a selection across two messages', async () => {
    const [first, second] = await messages();
    pressPointer(document);
    setSelection(rangeFromTo(first, words(first), second, words(second)));
    releasePointer(document);
    expect(askBar()).toBeNull();
  });
});
