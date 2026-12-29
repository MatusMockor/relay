import { chatConversationId, type ChatMember, type ChatReference } from '@relay/shared';
import { createDemoChatClient, demoChatIds } from '@relay/client/demo';
import { shownChatEntries } from '@relay/client';
import { describe, expect, it } from 'vitest';
import {
  applyMention,
  completeMention,
} from '../src/features/messenger/mentions/mention-completion';
import {
  conversationOptions,
  everyoneOptions,
  type MentionSources,
  personOptions,
} from '../src/features/messenger/mentions/mention-options';
import {
  type MentionText,
  outgoingText,
  plainMentionText,
  typedText,
} from '../src/features/messenger/mentions/mention-text';

const JANA: ChatReference = { type: 'member', memberId: 'U2' };
const VALUE: MentionText = {
  text: 'Ahoj @Jana, pozri',
  mentions: [{ start: 5, end: 10, reference: JANA }],
};

const edited = (text: string, caret: number) => outgoingText(typedText(VALUE, text, caret));

const sources = async (): Promise<MentionSources> => {
  const client = createDemoChatClient();
  const members: ChatMember[] = await client.listMembers(demoChatIds.acme);
  const entries = shownChatEntries(
    await client.listConnections(),
    await client.listConversations(),
  );
  return {
    people: personOptions(members),
    everyone: everyoneOptions('channel'),
    conversations: conversationOptions(entries, demoChatIds.acme),
  };
};

const offered = async (text: string) =>
  completeMention(plainMentionText(text), text.length, await sources())?.options.map(
    (option) => option.label,
  ) ?? null;

describe('text with mentions', () => {
  it('sends the id of a picked mention and typed text as text', () => {
    expect(outgoingText(VALUE)).toBe('Ahoj <@U2>, pozri');
    expect(outgoingText(plainMentionText('@Jana <@U2> <!channel> 1 < 2'))).toBe(
      '@Jana <\\@U2> <\\!channel> 1 < 2',
    );
  });

  it.each([
    ['before it', 'No Ahoj @Jana, pozri', 3, 'No Ahoj <@U2>, pozri'],
    ['right before it', 'Ahoj x@Jana, pozri', 6, 'Ahoj x<@U2>, pozri'],
    ['right after it', 'Ahoj @Janaa, pozri', 11, 'Ahoj <@U2>a, pozri'],
    ['after it', 'Ahoj @Jana, pozri!', 18, 'Ahoj <@U2>, pozri!'],
    ['by replacing the text around it', '@Jana', 5, '@Jana'],
  ])('follows an edit %s', (_name, text, caret, sent) => {
    expect(edited(text, caret)).toBe(sent);
  });

  it.each([
    ['a letter inside', 'Ahoj @Janaa, pozri', 10],
    ['a deleted letter', 'Ahoj @Jan, pozri', 9],
    ['a new line inside', 'Ahoj @Ja\nna, pozri', 9],
  ])('turns the mention into plain text after %s', (_name, text, caret) => {
    expect(edited(text, caret)).toBe(text);
  });
});

describe('mention completion', () => {
  it('finds members regardless of accents and case', async () => {
    expect(await offered('ahoj @polak')).toEqual(['@Zuzana Poláková']);
    expect(await offered('@zuzana p')).toEqual(['@Zuzana Poláková']);
  });

  it('offers everyone only after all people', async () => {
    const labels = await offered('@');

    expect(labels?.slice(-3)).toEqual(['@here', '@channel', '@everyone']);
    expect(labels?.slice(0, -3)).toHaveLength(6);
    expect(await offered('@chan')).toEqual(['@channel']);
    expect(everyoneOptions('direct')).toEqual([]);
  });

  it('offers channels of the same workspace only', async () => {
    expect(await offered('pozri #')).toEqual(['#kavicka', '#nasadenia', '#vedenie', '#vseobecne']);
    expect(await offered('#novy')).toBeNull();
  });

  it.each(['peter@novak', 'a#1', '@zuzana ', '@nikto', '@'.repeat(2)])(
    'offers nothing for %s',
    async (text) => {
      expect(await offered(text)).toBeNull();
    },
  );

  it('replaces the typed part and does not offer the finished mention again', async () => {
    const all = await sources();
    const typed = plainMentionText('pre #nas dnes');
    const found = completeMention(typed, 8, all);
    expect(found?.options).toHaveLength(1);
    const option = found?.options[0];
    const done = found && option ? applyMention(typed, found, option) : null;

    expect(done?.value.text).toBe('pre #nasadenia dnes');
    expect(done?.caret).toBe(15);
    expect(done && outgoingText(done.value)).toBe('pre <#C02RELEASES> dnes');
    expect(done && completeMention(done.value, 14, all)).toBeNull();
    expect(chatConversationId(demoChatIds.acme, 'C02RELEASES')).toBe(demoChatIds.releases);
  });
});
