import { foldText } from '@relay/client';
import { describe, expect, it } from 'vitest';
import type { CustomEmoji } from '../src/features/emoji/custom-emoji';
import { completionAction } from '../src/features/emoji/completion-action';
import {
  applyEmojiCompletion,
  completeEmoji,
  type EmojiCompletion,
  MAX_COMPLETIONS,
} from '../src/features/emoji/emoji-completion';
import { allOptions } from '../src/features/emoji/emoji-options';
import { searchEmoji } from '../src/features/emoji/emoji-search';
import { slovakKeywords } from '../src/features/emoji/slovak-keywords';

const CUSTOM: readonly CustomEmoji[] = [
  { name: 'rocket_team', url: 'https://emoji.example.com/rocket-team.png' },
  { name: 'pokazene', url: 'alias:neexistuje' },
  { name: 'thumbsup', url: 'https://emoji.example.com/thumbsup.png' },
];

const found = (query: string, customEmoji: readonly CustomEmoji[] = []): readonly string[] =>
  searchEmoji(allOptions(customEmoji), query).map((option) => option.name);

const completed = (text: string, customEmoji: readonly CustomEmoji[] = []): EmojiCompletion => {
  const completion = completeEmoji(text, text.length, customEmoji);
  expect(completion).not.toBeNull();
  return completion ?? { start: 0, end: 0, query: '', options: [] };
};

describe('searchEmoji', () => {
  it('ranks the exact name first, then names that start with the query', () => {
    const names = found('heart');
    expect(names[0]).toBe('heart');
    expect(names).toEqual(expect.arrayContaining(['heart_eyes', 'broken_heart']));
    expect(names.indexOf('heart_eyes')).toBeLessThan(names.indexOf('broken_heart'));
  });

  it.each([
    ['thumbsup', '+1'],
    ['+1', '+1'],
    ['-1', '-1'],
    [':tada:', 'tada'],
    ['White Check', 'white_check_mark'],
    ['flag sk', 'flag-sk'],
  ])('finds %s as %s', (query, expected) => {
    expect(found(query)[0]).toBe(expected);
  });

  it('returns nothing for an empty or unmatched query', () => {
    expect(found('  ')).toEqual([]);
    expect(found('qqqqq')).toEqual([]);
  });

  it('finds usable custom emoji and lets them take over a standard name', () => {
    expect(found('rocket', CUSTOM)).toEqual(['rocket', 'rocket_team']);
    expect(found('pokazene', CUSTOM)).toEqual([]);
    expect(found('thumbsup', CUSTOM)).toEqual(['thumbsup']);
    expect(found('+1', CUSTOM)).toEqual(['+1']);
  });
});

describe('searchEmoji with accents', () => {
  it('ignores accents in the query and in custom names', () => {
    const accented = [{ name: 'káva', url: 'https://emoji.example.com/kava.png' }];
    expect(found('káva', accented)[0]).toBe('káva');
    expect(found('kava', accented)[0]).toBe('káva');
  });
});

describe('searchEmoji in Slovak', () => {
  it.each([
    ['srdce', 'heart'],
    ['smiech', 'joy'],
    ['káva', 'coffee'],
    ['kava', 'coffee'],
    ['Ďakujem', 'pray'],
    ['dakuj', 'pray'],
    ['palec hore', '+1'],
    ['hotovo', 'white_check_mark'],
    ['slovensko', 'flag-sk'],
  ])('finds %s as %s', (query, expected) => {
    expect(found(query)).toContain(expected);
  });

  it('puts the exact word first and keeps English names ahead of weaker matches', () => {
    expect(found('srdce')[0]).toBe('heart');
    expect(found('pes')[0]).toBe('dog');
    expect(found('fire')[0]).toBe('fire');
  });

  it('names only emoji that exist and finds each word without accents too', () => {
    const known = new Set(allOptions([]).map(({ name }) => name));
    expect(slovakKeywords.size).toBeGreaterThan(300);
    slovakKeywords.forEach((words, name) => {
      expect(known).toContain(name);
      words.forEach((word) => {
        expect(found(word)).toContain(name);
        expect(found(foldText(word))).toContain(name);
      });
    });
  });

  it('completes a Slovak word while typing', () => {
    expect(completed('Dáme :kavi').options.map(({ name }) => name)).toEqual(['coffee']);
  });
});

describe('completeEmoji', () => {
  it('offers names for the word being typed', () => {
    const completion = completed('Super :tad');
    expect(completion).toMatchObject({ start: 6, end: 10, query: 'tad' });
    expect(completion.options[0]?.name).toBe('tada');
  });

  it('limits the number of offers', () => {
    expect(completed(':he').options).toHaveLength(MAX_COMPLETIONS);
  });

  it.each(['', 'ahoj', ':', ':h', 'o 10:30', 'https://example', ':tada:', ':tada ', ':qqqqq'])(
    'stays quiet after %j',
    (text) => {
      expect(completeEmoji(text, text.length, [])).toBeNull();
    },
  );

  it('looks only at the text before the caret', () => {
    expect(completeEmoji('ahoj :tada', 4, [])).toBeNull();
    expect(completeEmoji(':tada a viac', 5, [])).toMatchObject({ start: 0, end: 5 });
  });
});

describe('applyEmojiCompletion', () => {
  const pick = (text: string, caret: number, tone: 3 | null) => {
    const completion = completeEmoji(text, caret, []);
    const option = completion?.options[0];
    expect(option).toBeDefined();
    return completion === null || option === undefined
      ? null
      : applyEmojiCompletion(text, completion, option, tone);
  };

  it('replaces the typed part and puts the caret after a space', () => {
    expect(pick('Ahoj :tad', 9, null)).toEqual({ text: 'Ahoj :tada: ', caret: 12 });
    expect(pick('Ahoj :tad svet', 9, null)).toEqual({ text: 'Ahoj :tada: svet', caret: 12 });
  });

  it('adds the skin tone only where it applies', () => {
    expect(pick(':wave', 5, 3)?.text).toBe(':wave::skin-tone-3: ');
    expect(pick(':tada', 5, 3)?.text).toBe(':tada: ');
  });
});

describe('completionAction', () => {
  it('moves around the list, picks and closes', () => {
    const completion = completed(':he');
    const last = completion.options.length - 1;
    expect(completionAction('ArrowDown', last, completion)).toEqual({
      kind: 'move',
      active: 0,
    });
    expect(completionAction('ArrowUp', 0, completion)).toEqual({ kind: 'move', active: last });
    ['Enter', 'Tab'].forEach((key) => {
      expect(completionAction(key, 1, completion)).toEqual({
        kind: 'pick',
        option: completion.options[1],
      });
    });
    expect(completionAction('Escape', 0, completion)).toEqual({ kind: 'close' });
    expect(completionAction('x', 0, completion)).toBeNull();
  });
});
