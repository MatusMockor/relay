// @vitest-environment jsdom
import type { ChatClient } from '@relay/client';
import { demoChatIds } from '@relay/client/demo';
import type { SendChatMessageInput } from '@relay/shared';
import { act, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openConversation } from '../src/features/mail/navigation';
import { patchComposer } from '../src/features/messenger/state/composer-store';
import {
  chooseMenuItem,
  click,
  composer,
  messageFeed,
  messageRow,
  messengerClient,
  pressIn,
  renderMessenger,
  resetMessenger,
  typeInto,
} from './support/messenger';
import { press, renderSources } from './support/source-app';

const THREAD_FEED = 'Správy vo vlákne';
const THREAD_FIELD = 'Odpovedať vo vlákne';
const ROOT = 'Zákazník schválil';

const recording = (overrides: Partial<ChatClient> = {}) => {
  const demo = messengerClient(overrides);
  const sent: SendChatMessageInput[] = [];
  const client: ChatClient = {
    ...demo,
    sendMessage: (input) => {
      sent.push(input);
      return demo.sendMessage(input);
    },
  };
  return { client, sent };
};

const settled = (): Promise<void> =>
  act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 100);
    });
  });

const heldBy = (row: HTMLElement): void => {
  act(() => {
    row.focus();
  });
  pressIn(row, 'Enter');
};

beforeEach(resetMessenger);
afterEach(resetMessenger);

describe('a held Enter', () => {
  it('opens the thread and never sends its restored draft', async () => {
    const { client, sent } = recording();
    renderMessenger({ client });
    const row = await messageRow(ROOT);
    heldBy(row);
    await messageFeed(THREAD_FEED);
    typeInto(composer(THREAD_FIELD), 'rozpísané');
    click(screen.getByRole('checkbox', { name: 'Poslať aj do kanála' }));
    click(screen.getByRole('button', { name: 'Zavrieť vlákno' }));

    heldBy(row);
    await messageFeed(THREAD_FEED);
    const field = composer(THREAD_FIELD);
    expect(document.activeElement).toBe(field);
    pressIn(field, 'Enter', { repeat: true });
    pressIn(field, 'Enter', { repeat: true, metaKey: true });
    await settled();
    expect(field.value).toBe('rozpísané');
    expect(sent).toEqual([]);

    pressIn(field, 'Enter');
    await waitFor(() => {
      expect(sent).toHaveLength(1);
    });
    expect(sent[0]).toMatchObject({ text: 'rozpísané', alsoInChannel: true });
  });

  it('does not save an edit', async () => {
    renderMessenger();
    await chooseMenuItem('Odhady k platbám', 'Upraviť');
    const editor = await screen.findByRole<HTMLTextAreaElement>('textbox', {
      name: 'Upraviť správu',
    });
    pressIn(editor, 'Enter', { repeat: true });
    typeInto(editor, 'Odhady doplním v utorok.');
    pressIn(editor, 'Enter', { repeat: true });

    expect(screen.getByRole('textbox', { name: 'Upraviť správu' })).toBe(editor);
    expect(editor.readOnly).toBe(false);
  });
});

describe('the focus of a thread that is still loading', () => {
  it('stays in the channel composer that is being written in', async () => {
    const demo = messengerClient();
    let load: () => void = () => undefined;
    const waiting = new Promise<void>((resolve) => {
      load = resolve;
    });
    const { client } = recording({
      getThread: async (input) => {
        await waiting;
        return demo.getThread(input);
      },
    });
    renderMessenger({ client });
    heldBy(await messageRow(ROOT));
    const field = composer();
    act(() => {
      field.focus();
    });
    act(load);
    await messageFeed(THREAD_FEED);

    expect(document.activeElement).toBe(field);
  });
});

describe('R with an open thread', () => {
  it.each<[string, ChatClient['getThread'], string]>([
    ['loading', () => new Promise(() => undefined), 'Načítavam vlákno…'],
    ['failed', () => Promise.reject(new Error('spadlo')), 'Vlákno sa nenačítalo'],
  ])('never writes to the channel while the thread is %s', async (_state, getThread, shown) => {
    const { client } = recording({ getThread });
    patchComposer({ conversationId: demoChatIds.general, threadTs: null }, { text: 'do kanála' });
    await renderSources({ demoChat: () => client });
    act(() => {
      openConversation(demoChatIds.general);
    });
    click(await screen.findByRole('button', { name: /3 odpovede/ }));
    await screen.findByText(shown);
    press('r');
    expect(document.activeElement).not.toBe(composer());

    click(screen.getByRole('button', { name: 'Zavrieť vlákno' }));
    press('r');
    expect(document.activeElement).toBe(composer());
  });
});
