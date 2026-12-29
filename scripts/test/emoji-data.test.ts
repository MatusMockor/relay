import { describe, expect, it } from 'vitest';
import { buildEmojiData } from '../emoji/emoji-data.ts';

const TONES = ['🏻', '🏼', '🏽', '🏾', '🏿'];

const EMOJI = [
  {
    hexcode: '1F44D',
    unicode: '👍',
    group: 1,
    order: 20,
    skins: TONES.map((tone) => ({ unicode: `👍${tone}` })),
  },
  {
    hexcode: '1F91D',
    unicode: '🤝',
    group: 1,
    order: 10,
    skins: [{ unicode: '🫱🏻‍🫲🏼' }, ...TONES.map((tone) => ({ unicode: `🤝${tone}` }))],
  },
  { hexcode: '1F600', unicode: '😀', group: 0, order: 1 },
  { hexcode: '1FAEB', unicode: '🫫', group: 0, order: 2 },
  { hexcode: '1F1E6', unicode: '🇦' },
];

const SHORTCODES = {
  '1F44D': ['+1', 'thumbsup'],
  '1F91D': 'handshake',
  '1F600': 'grinning',
};

describe('buildEmojiData', () => {
  it('groups named emoji in their order and keeps one light variant for the tones', () => {
    const data = buildEmojiData(EMOJI, SHORTCODES);
    expect(data['people']).toEqual([
      ['🤝', 'handshake', '🤝🏻'],
      ['👍', '+1 thumbsup', '👍🏻'],
    ]);
    expect(data['smileys']).toEqual([['😀', 'grinning']]);
    expect(data['flags']).toEqual([]);
  });
});
