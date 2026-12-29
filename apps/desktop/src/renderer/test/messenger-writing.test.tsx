// @vitest-environment jsdom
import { demoChatIds } from '@relay/client/demo';
import type { SendChatMessageInput } from '@relay/shared';
import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useToastStore } from '../src/state/toast-store';
import {
  chooseMenuItem,
  click,
  composer,
  messageFeed,
  messageRow,
  messengerClient,
  openMessageMenu,
  pressIn,
  renderMessenger,
  resetMessenger,
  typeInto,
} from './support/messenger';

const THREAD_FEED = 'Správy vo vlákne';
const THREAD_FIELD = 'Odpovedz vo vlákne…';

const openThread = async () => {
  click(await screen.findByRole('button', { name: /3 odpovede/ }));
  await messageFeed(THREAD_FEED);
};

describe('writing in a conversation', () => {
  beforeEach(resetMessenger);
  afterEach(resetMessenger);

  it('sends with Enter, keeps Shift+Enter for a new line and clears the field', async () => {
    renderMessenger();
    await messageFeed();
    typeInto(composer(), 'Pozriem sa na to');
    pressIn(composer(), 'Enter', { shiftKey: true });
    expect(composer().value).toBe('Pozriem sa na to');

    pressIn(composer(), 'Enter');

    expect(await messageRow('Pozriem sa na to')).toBeDefined();
    await waitFor(() => {
      expect(composer().value).toBe('');
    });
  });

  it('sends with Cmd+Enter too', async () => {
    renderMessenger();
    await messageFeed();
    typeInto(composer(), 'Cez príkaz');
    pressIn(composer(), 'Enter', { metaKey: true });

    expect(await messageRow('Cez príkaz')).toBeDefined();
  });

  it('keeps an unsent draft for every conversation', async () => {
    const { show } = renderMessenger();
    await messageFeed();
    typeInto(composer(), 'rozpísané');

    show(demoChatIds.zuzana);
    await messageRow('Pozrel som ten návrh');
    expect(composer().value).toBe('');
    show(demoChatIds.general);
    await messageRow('Zákazník schválil');

    expect(composer().value).toBe('rozpísané');
  });

  it('shows an uncertain send and sends again only when asked', async () => {
    const inputs: SendChatMessageInput[] = [];
    renderMessenger({
      client: messengerClient({
        sendMessage: (input) => {
          inputs.push(input);
          return Promise.resolve({ status: 'uncertain' });
        },
      }),
    });
    await messageFeed();
    typeInto(composer(), 'Raz a dosť');
    pressIn(composer(), 'Enter');

    expect((await screen.findByRole('alert')).textContent).toContain('Neisté odoslanie');
    pressIn(composer(), 'Enter');
    expect(inputs).toHaveLength(1);
    expect(composer().value).toBe('Raz a dosť');

    click(screen.getByRole('button', { name: 'Poslať znova' }));
    await waitFor(() => {
      expect(inputs).toHaveLength(2);
    });
    click(await screen.findByRole('button', { name: 'Odišla, zahodiť text' }));
    expect(composer().value).toBe('');
  });

  it('completes an emoji name without sending the message', async () => {
    renderMessenger();
    await messageFeed();
    typeInto(composer(), 'Super :tad');
    expect(await screen.findByRole('listbox', { name: 'Návrhy emoji' })).toBeDefined();

    pressIn(composer(), 'Enter');

    expect(composer().value).toBe('Super :tada: ');
  });

  it('replies in a thread and can post the reply to the channel as well', async () => {
    renderMessenger();
    await openThread();
    typeInto(composer(THREAD_FIELD), 'Stihneme to');
    click(screen.getByRole('checkbox', { name: 'Poslať aj do kanála' }));
    pressIn(composer(THREAD_FIELD), 'Enter');

    expect(await messageRow('Stihneme to', THREAD_FEED)).toBeDefined();
    const inChannel = await messageRow('Stihneme to');
    expect(within(inChannel).getByText('odpoveď vo vlákne')).toBeDefined();
    expect(await screen.findByRole('button', { name: /4 odpovede/ })).toBeDefined();
  });

  it('closes the thread with Escape and returns focus to where it was opened', async () => {
    renderMessenger();
    const summary = await screen.findByRole('button', { name: /3 odpovede/ });
    act(() => {
      summary.focus();
    });
    click(summary);
    await messageFeed(THREAD_FEED);
    const field = composer(THREAD_FIELD);
    expect(document.activeElement).toBe(field);

    pressIn(field, 'Escape');
    expect(screen.getByRole('complementary', { name: 'Vlákno' })).toBeDefined();
    pressIn(document.body, 'Escape');

    expect(screen.queryByRole('complementary', { name: 'Vlákno' })).toBeNull();
    expect(document.activeElement).toBe(summary);
  });

  it('toggles an existing reaction', async () => {
    renderMessenger();
    const reaction = async (count: number) =>
      within(await messageRow('Zákazník schválil')).findByRole('button', {
        name: `Reakcia tada, počet ${String(count)}`,
      });
    click(await reaction(3));
    expect((await reaction(4)).getAttribute('aria-pressed')).toBe('true');

    click(await reaction(4));
    expect((await reaction(3)).getAttribute('aria-pressed')).toBe('false');
  });

  it('adds a new reaction through the picker', async () => {
    renderMessenger();
    await chooseMenuItem('Odhady k platbám', 'Pridať reakciu');
    const picker = await screen.findByRole('dialog', { name: 'Výber emoji' });
    const search = within(picker).getByRole('combobox');
    act(() => {
      search.focus();
    });
    typeInto(search as HTMLTextAreaElement, 'rocket');
    pressIn(search, 'Enter');

    const row = await messageRow('Odhady k platbám');
    expect(
      await within(row).findByRole('button', { name: 'Reakcia rocket, počet 1' }),
    ).toBeDefined();
  });

  it('edits an own message in place', async () => {
    renderMessenger();
    await chooseMenuItem('Odhady k platbám', 'Upraviť');
    const editor = await screen.findByRole<HTMLTextAreaElement>('textbox', {
      name: 'Upraviť správu',
    });
    typeInto(editor, 'Odhady doplním v utorok.');
    pressIn(editor, 'Enter');

    const row = await messageRow('Odhady doplním v utorok.');
    expect(within(row).getByText('upravené')).toBeDefined();
    expect(screen.queryByRole('textbox', { name: 'Upraviť správu' })).toBeNull();
  });

  it('drops an edit on Escape', async () => {
    renderMessenger();
    await chooseMenuItem('Odhady k platbám', 'Upraviť');
    const editor = await screen.findByRole<HTMLTextAreaElement>('textbox', {
      name: 'Upraviť správu',
    });
    typeInto(editor, 'zahodiť');
    pressIn(editor, 'Escape');

    expect(await messageRow('Odhady k platbám doplním do stredy.')).toBeDefined();
  });

  it('deletes an own message only after a confirmation', async () => {
    renderMessenger();
    await chooseMenuItem('Odhady k platbám', 'Vymazať…');
    click(await screen.findByRole('button', { name: /Zrušiť/ }));
    expect(await messageRow('Odhady k platbám')).toBeDefined();

    await chooseMenuItem('Odhady k platbám', 'Vymazať…');
    click(await screen.findByRole('button', { name: /^Vymazať/ }));

    await waitFor(() => {
      expect(screen.queryByText('Odhady k platbám', { exact: false })).toBeNull();
    });
  });

  it('opens a message in Slack and runs an added menu action', async () => {
    const checked: string[] = [];
    const { opened } = renderMessenger({
      extensions: [
        {
          id: 'check',
          label: 'Skontrolovať v kóde',
          run: (message) => {
            checked.push(message.text);
          },
        },
      ],
    });
    await chooseMenuItem('Podrobnosti sú', 'Otvoriť v Slacku');
    await waitFor(() => {
      expect(opened).toHaveLength(1);
    });
    expect(opened[0]).toMatch(/^https:\/\/acme-digital\.slack\.com\//);

    await chooseMenuItem('Podrobnosti sú', 'Skontrolovať v kóde');
    expect(checked).toEqual(['Podrobnosti sú v tikete ACME-142.']);
  });

  it('does not offer to edit messages of other people', async () => {
    renderMessenger();
    const menu = await openMessageMenu('Podrobnosti sú');

    expect(within(menu).queryByRole('menuitem', { name: /Upraviť/ })).toBeNull();
    expect(within(menu).queryByRole('menuitem', { name: /Vymazať/ })).toBeNull();
  });

  it('downloads a file and reports a failure', async () => {
    const base = messengerClient();
    let fail = false;
    const listed = await base.listMessages({
      conversationId: demoChatIds.random,
      before: null,
      limit: 10,
    });
    const messages = listed.messages.map((message) => ({
      ...message,
      files: message.files.map((file) => ({ ...file, isImage: false, name: 'zmluva.pdf' })),
    }));
    const { saved } = renderMessenger({
      conversationId: demoChatIds.random,
      client: {
        ...base,
        listMessages: () => Promise.resolve({ messages, nextBefore: null }),
        readFile: (input) => (fail ? Promise.reject(new Error('spadlo')) : base.readFile(input)),
      },
    });
    const button = await screen.findByRole('button', { name: 'Stiahnuť zmluva.pdf' });
    click(button);
    await waitFor(() => {
      expect(saved.map((item) => item.name)).toEqual(['zmluva.pdf']);
    });

    fail = true;
    await waitFor(() => {
      expect(button.hasAttribute('disabled')).toBe(false);
    });
    click(button);
    await waitFor(() => {
      expect(useToastStore.getState().toast?.message).toContain('Súbor zmluva.pdf');
    });
  });
});
