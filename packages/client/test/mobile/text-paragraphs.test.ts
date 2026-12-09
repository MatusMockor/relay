import { paragraphsOf } from '@relay/client/mobile';
import { describe, expect, it } from 'vitest';

const textOf = (text: string, quoted: boolean): string =>
  paragraphsOf(text, quoted).flat().join('');

describe('plain text paragraphs', () => {
  it('splits the own text from the quoted text and strips nested quote marks', () => {
    const text = 'Odpoveď\n\n> Pôvodný https://relay.sk/q\n>> Starší';

    expect(textOf(text, false)).toBe('Odpoveď');
    expect(textOf(text, true)).toBe('Pôvodný https://relay.sk/qStarší');
  });

  it('finds no own text in a mail that is only a quote', () => {
    expect(paragraphsOf('> Pôvodný text', false)).toEqual([]);
    expect(textOf('> Pôvodný text', true)).toBe('Pôvodný text');
  });
});
