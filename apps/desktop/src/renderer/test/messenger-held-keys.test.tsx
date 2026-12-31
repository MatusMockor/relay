// @vitest-environment jsdom
import type { ChatClient } from '@relay/client';
import { demoChatIds } from '@relay/client/demo';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openConversation } from '../src/features/mail/navigation';
import { patchComposer } from '../src/features/messenger/state/composer-store';
import { useUiStore } from '../src/state/ui-store';
import { gate } from './features-support';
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
import { renderNext, resetNext, rowOf } from './support/render-next';
import { press, renderSources } from './support/source-app';
import { ROOT_TEXT, threadClient } from './support/thread-workspace';

const THREAD_FEED = 'Správy vo vlákne';
const THREAD_FIELD = 'Odpovedať vo vlákne';
const ROOT = 'Zákazník schválil';
const conversationId = demoChatIds.general;

const readThread = async (client: ChatClient, threadTs: string): Promise<readonly string[]> =>
  (await client.getThread({ conversationId, threadTs })).map(({ text }) => text);

const readChannel = async (client: ChatClient): Promise<readonly string[]> =>
  (await client.listMessages({ conversationId, before: null, limit: 50 })).messages.map(
    ({ text }) => text,
  );

const threadOf = async (client: ChatClient, text: string): Promise<string> => {
  const { messages } = await client.listMessages({ conversationId, before: null, limit: 50 });
  return messages.find((message) => message.text.includes(text))?.ts ?? '';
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

const reset = (): void => {
  resetNext();
  resetMessenger();
};

beforeEach(reset);
afterEach(reset);

describe('a held Enter', () => {
  it('opens the thread and never sends its restored draft', async () => {
    const client = messengerClient();
    const threadTs = await threadOf(client, ROOT);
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
    expect(await readThread(client, threadTs)).not.toContain('rozpísané');
    expect(await readChannel(client)).not.toContain('rozpísané');

    pressIn(field, 'Enter');
    expect(await messageRow('rozpísané', THREAD_FEED)).toBeDefined();
    expect(await messageRow('rozpísané')).toBeDefined();
    const inThread = await readThread(client, threadTs);
    expect(inThread.filter((text) => text === 'rozpísané')).toHaveLength(1);
    expect(field.value).toBe('');
  });

  it('that opened a conversation from Na rade never sends its restored drafts', async () => {
    const { client, key } = await threadClient('channel', true);
    const threadTs = await threadOf(client, ROOT_TEXT);
    patchComposer({ conversationId, threadTs }, { text: 'do vlákna', alsoInChannel: true });
    patchComposer({ conversationId, threadTs: null }, { text: 'do kanála' });
    renderNext({ chat: client });
    await waitFor(() => {
      expect(rowOf(key)).toBeDefined();
    });
    act(() => {
      useUiStore.setState({ nextKey: key });
    });
    press('Enter');
    await messageFeed(THREAD_FEED);
    pressIn(document.activeElement ?? document.body, 'Enter', { repeat: true });

    for (const field of [composer(THREAD_FIELD), composer()]) {
      act(() => {
        field.focus();
      });
      pressIn(field, 'Enter', { repeat: true });
      act(() => {
        fireEvent.keyUp(field, { key: 'Enter' });
      });
    }
    await settled();
    expect(composer(THREAD_FIELD).value).toBe('do vlákna');
    expect(composer().value).toBe('do kanála');
    const kept = await readThread(client, threadTs);
    expect(kept).not.toContain('do vlákna');
    expect(await readChannel(client)).toEqual([ROOT_TEXT]);

    pressIn(composer(THREAD_FIELD), 'Enter');
    expect(await messageRow('do vlákna', THREAD_FEED)).toBeDefined();
    expect(await readThread(client, threadTs)).toEqual([...kept, 'do vlákna']);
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
    const held = gate();
    renderMessenger({ client: messengerClient({}, { threadReads: held.wait }) });
    heldBy(await messageRow(ROOT));
    const field = composer();
    act(() => {
      field.focus();
    });
    act(held.open);
    await messageFeed(THREAD_FEED);

    expect(document.activeElement).toBe(field);
  });
});

describe('R with an open thread', () => {
  it.each([
    ['loading', gate().wait, 'Načítavam vlákno…'],
    ['failed', () => Promise.reject(new Error('spadlo')), 'Vlákno sa nenačítalo'],
  ])('never writes to the channel while the thread is %s', async (_state, threadReads, shown) => {
    const client = messengerClient({}, { threadReads });
    patchComposer({ conversationId, threadTs: null }, { text: 'do kanála' });
    await renderSources({ demoChat: () => client });
    act(() => {
      openConversation(conversationId);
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
