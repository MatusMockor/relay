import { describe, expect, it } from 'vitest';
import { excerptOf, wordMarks } from '../src/features/search/chat/word-marks';

const markedIn = (text: string, query: string): string =>
  Array.from(text)
    .map((char, index) => (wordMarks(text, query)[index] === true ? char : '_'))
    .join('');

describe('marks of a found message', () => {
  it('marks the start of words regardless of accents and case', () => {
    expect(markedIn('Faktúra a FAKTÚRY', 'faktur')).toBe('Faktúr____FAKTÚR_');
    expect(markedIn('nová obnova', 'nova')).toBe('nová_______');
  });

  it('marks every word of the query', () => {
    expect(markedIn('Nový košík je hotový', 'kosik novy')).toBe('Nový_košík__________');
  });

  it('starts the excerpt shortly before the first match', () => {
    const text = `${'Dlhý úvod správy. '.repeat(6)}Potom príde faktúra za november.`;
    const excerpt = excerptOf(text, 'faktura');
    expect(excerpt.startsWith('… ')).toBe(true);
    expect(excerpt.indexOf('faktúra')).toBeLessThan(35);
    expect(excerptOf('Faktúra prišla.\nDruhý riadok', 'faktura')).toBe(
      'Faktúra prišla. Druhý riadok',
    );
  });
});
