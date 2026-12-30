// @vitest-environment jsdom
import { demoChatIds } from '@relay/client/demo';
import type { ChatClient } from '@relay/client';
import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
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

const recording = () => {
  const demo = messengerClient();
  const sent: string[] = [];
  const edited: string[] = [];
  const client: ChatClient = {
    ...demo,
    sendMessage: (input) => {
      sent.push(input.text);
      return demo.sendMessage(input);
    },
    editMessage: (input) => {
      edited.push(input.text);
      return demo.editMessage(input);
    },
  };
  return { client, sent, edited };
};

const suggestions = () => screen.findByRole('listbox', { name: 'Návrhy zmienok' });
const labels = (list: HTMLElement) =>
  within(list)
    .getAllByRole('option')
    .map((option) => option.textContent);

describe('mentions in a conversation', () => {
  beforeEach(resetMessenger);
  afterEach(resetMessenger);

  it('shows a name in the field and sends the id', async () => {
    const { client, sent } = recording();
    renderMessenger({ client });
    await messageRow('Zákazník schválil');
    typeInto(composer(), 'Ahoj @polak');
    await suggestions();

    pressIn(composer(), 'Enter');
    expect(composer().value).toBe('Ahoj @Zuzana Poláková ');
    expect(sent).toEqual([]);
    typeInto(composer(), 'Ahoj @Zuzana Poláková pozri #nas');
    pressIn(composer(), 'Tab');
    expect(composer().value).toBe('Ahoj @Zuzana Poláková pozri #nasadenia ');
    pressIn(composer(), 'Enter');

    await waitFor(() => {
      expect(sent).toEqual(['Ahoj <@U01ZUZANA> pozri <#C02RELEASES> ']);
    });
    const row = await messageRow('Ahoj');
    expect(within(row).getByText('@Zuzana Poláková').classList.contains('cm-at')).toBe(true);
    expect(within(row).getByRole('button', { name: '#nasadenia' })).toBeDefined();
  });

  it('keeps typed text that only looks like a mention', async () => {
    const { client, sent } = recording();
    renderMessenger({ client });
    await messageFeed();
    typeInto(composer(), '@Zuzana Poláková a <@U01ZUZANA> <!channel> 1 < 2');
    pressIn(composer(), 'Enter');

    await waitFor(() => {
      expect(sent).toEqual(['@Zuzana Poláková a <\\@U01ZUZANA> <\\!channel> 1 < 2']);
    });
    const row = await messageRow('a <@U01ZUZANA> <!channel> 1 < 2');
    expect(row.querySelector('.cm-at')).toBeNull();
  });

  it('moves with arrows and closes with Escape without leaving the field', async () => {
    renderMessenger();
    await messageRow('Zákazník schválil');
    typeInto(composer(), '@');
    const list = await suggestions();
    const selected = () => within(list).getByRole('option', { selected: true }).textContent;
    const first = selected();

    pressIn(composer(), 'ArrowDown');
    expect(selected()).not.toBe(first);
    pressIn(composer(), 'ArrowUp');
    expect(selected()).toBe(first);
    pressIn(composer(), 'Escape');

    expect(screen.queryByRole('listbox')).toBeNull();
    expect(composer().value).toBe('@');
  });

  it('offers everyone last and warns about it', async () => {
    const { client, sent } = recording();
    renderMessenger({ client });
    await messageRow('Zákazník schválil');
    typeInto(composer(), '@');
    const list = await suggestions();
    expect(labels(list).slice(-3)).toEqual([
      '@hereUpozorní všetkých',
      '@channelUpozorní všetkých',
      '@everyoneUpozorní všetkých',
    ]);

    click(within(list).getByRole('option', { name: /@channel/ }));
    pressIn(composer(), 'Enter');

    await waitFor(() => {
      expect(sent).toEqual(['<!channel> ']);
    });
  });

  it('does not offer everyone in a direct conversation', async () => {
    renderMessenger({ conversationId: demoChatIds.zuzana });
    await messageRow('Pozrel som ten návrh');
    typeInto(composer(), '@');

    expect(labels(await suggestions()).join()).not.toContain('Upozorní všetkých');
  });

  it('edits an own message by names and saves the original ids', async () => {
    const { client, edited } = recording();
    await client.sendMessage({
      conversationId: demoChatIds.general,
      threadTs: null,
      text: 'Kukni <@U01PETER> v <#C02RELEASES>',
      alsoInChannel: false,
    });
    renderMessenger({ client });
    await chooseMenuItem('Kukni', 'Upraviť');
    const editor = await screen.findByRole<HTMLTextAreaElement>('textbox', {
      name: 'Upraviť správu',
    });
    expect(editor.value).toBe('Kukni @Peter Novák v #nasadenia');

    typeInto(editor, 'Kukni @Peter Novák v #nasadenia a @luc');
    await suggestions();
    pressIn(editor, 'Enter');
    pressIn(editor, 'Enter');

    await waitFor(() => {
      expect(edited).toEqual(['Kukni <@U01PETER> v <#C02RELEASES> a <@U01LUCIA> ']);
    });
  });
});
