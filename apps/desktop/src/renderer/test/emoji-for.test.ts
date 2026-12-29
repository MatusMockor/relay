import { describe, expect, it } from 'vitest';
import type { CustomEmoji } from '../src/features/emoji/custom-emoji';
import { emojiFor } from '../src/features/emoji/emoji-for';

const PARTY = 'https://emoji.example.com/party.png';

const CUSTOM: readonly CustomEmoji[] = [
  { name: 'party', url: PARTY },
  { name: 'oslava', url: 'alias:party' },
  { name: 'velka_oslava', url: 'alias:oslava' },
  { name: 'super', url: 'alias:+1' },
  { name: 'mavanie', url: 'alias:wave::skin-tone-5' },
  { name: 'heart', url: 'alias:heart' },
  { name: 'kruh_a', url: 'alias:kruh_b' },
  { name: 'kruh_b', url: 'alias:kruh_a' },
  { name: 'mimo', url: 'alias:neexistuje' },
  { name: 'skript', url: 'javascript:alert(1)' },
];

const character = (value: string) => ({ kind: 'character', character: value });
const image = (url: string) => ({ kind: 'image', url });
const UNKNOWN = { kind: 'unknown' };

describe('emojiFor', () => {
  it.each([
    ['+1', '👍'],
    ['thumbsup', '👍'],
    ['white_check_mark', '✅'],
    ['heart', '❤️'],
    ['flag-sk', '🇸🇰'],
    ['keycap_star', '*️⃣'],
    ['skin-tone-2', '🏻'],
    [':tada:', '🎉'],
  ])('finds the standard emoji %s', (name, expected) => {
    expect(emojiFor(name, [])).toEqual(character(expected));
  });

  it.each(['neexistuje', '', ':', 'constructor', '__proto__'])('reports %j as unknown', (name) => {
    expect(emojiFor(name, CUSTOM)).toEqual(UNKNOWN);
  });

  it.each([
    ['wave::skin-tone-2', '👋🏻'],
    ['wave::skin-tone-3', '👋🏼'],
    [':wave::skin-tone-6:', '👋🏿'],
    ['female-doctor::skin-tone-4', '👩🏽‍⚕️'],
    ['people_holding_hands::skin-tone-5', '🧑🏾‍🤝‍🧑🏾'],
    ['man_and_woman_holding_hands::skin-tone-3', '👫🏼'],
  ])('applies the skin tone in %s', (name, expected) => {
    expect(emojiFor(name, [])).toEqual(character(expected));
  });

  it('takes the skin tone from a separate field and prefers the one in the name', () => {
    expect(emojiFor('wave', [], 3)).toEqual(character('👋🏼'));
    expect(emojiFor('wave::skin-tone-6', [], 3)).toEqual(character('👋🏿'));
    expect(emojiFor('wave', [], null)).toEqual(character('👋'));
  });

  it('falls back to the plain character when the tone does not apply', () => {
    expect(emojiFor('tada::skin-tone-3', [])).toEqual(character('🎉'));
    expect(emojiFor('wave::skin-tone-9', [])).toEqual(character('👋'));
  });

  it('returns the image of a custom emoji and follows its aliases', () => {
    expect(emojiFor('party', CUSTOM)).toEqual(image(PARTY));
    expect(emojiFor('velka_oslava', CUSTOM)).toEqual(image(PARTY));
  });

  it('follows an alias to a standard emoji with its tone', () => {
    expect(emojiFor('super', CUSTOM)).toEqual(character('👍'));
    expect(emojiFor('super::skin-tone-2', CUSTOM)).toEqual(character('👍🏻'));
    expect(emojiFor('mavanie', CUSTOM)).toEqual(character('👋🏾'));
  });

  it('prefers the custom emoji over the standard one of the same name', () => {
    expect(emojiFor('tada', [{ name: 'tada', url: PARTY }])).toEqual(image(PARTY));
  });

  it('ends alias loops and unresolvable aliases', () => {
    expect(emojiFor('kruh_a', CUSTOM)).toEqual(UNKNOWN);
    expect(emojiFor('mimo', CUSTOM)).toEqual(UNKNOWN);
    expect(emojiFor('heart', CUSTOM)).toEqual(character('❤️'));
  });

  it('refuses a custom emoji that is not an image address', () => {
    expect(emojiFor('skript', CUSTOM)).toEqual(UNKNOWN);
  });
});
