import { describe, expect, it } from 'vitest';
import {
  attemptWords,
  deadlineWords,
  elapsedWords,
  failureWords,
  needWords,
  quietWords,
  runStatus,
} from '../src/features/agents/run-words';

const NOW = new Date(2027, 0, 2, 13, 50);

const minutesAgo = (minutes: number): string =>
  new Date(NOW.getTime() - minutes * 60_000).toISOString();

describe('words of a run', () => {
  it.each([
    ['review', null, 'Kontrola výsledku'],
    ['approval', 'Rozpočet na apríl', 'Schválenie: Rozpočet na apríl'],
    ['question', 'Ktorú farbu\n  použiť?', 'Otázka: Ktorú farbu použiť?'],
    ['question', '  ', 'Otázka'],
    ['confirmation', null, 'Návrh na rozhodnutie'],
    ['permission', null, 'Povolenie pre príkaz'],
    ['other', null, 'Čaká na odpoveď alebo schválenie'],
    ['other', 'Žiadosť o pripojenie', 'Žiadosť o pripojenie'],
  ] as const)('says what %s with %s needs', (kind, text, words) => {
    expect(needWords({ kind, text })).toBe(words);
  });

  it('names a deadline only when the server sent one', () => {
    expect(deadlineWords(null, NOW)).toBeNull();
    expect(deadlineWords(new Date(2027, 0, 2, 14, 5).toISOString(), NOW)).toBe('do 14:05');
    expect(deadlineWords(new Date(2027, 0, 4, 9, 0).toISOString(), NOW)).toBe('do 4. 1. o 9:00');
    expect(deadlineWords(new Date(2027, 0, 2, 13, 5).toISOString(), NOW)).toBe('platilo do 13:05');
  });

  it.each([
    [0, 'menej ako minútu'],
    [18, '18 min'],
    [60, '1 h'],
    [359, '5 h'],
    [24 * 60, '1 deň'],
    [3 * 24 * 60, '3 dni'],
    [5 * 24 * 60, '5 dní'],
  ])('measures %s minutes as %s', (minutes, words) => {
    expect(elapsedWords(minutesAgo(minutes), NOW)).toBe(words);
    expect(quietWords({ since: minutesAgo(minutes) }, NOW)).toBe(`Ticho ${words}`);
  });

  it('counts only repeated attempts', () => {
    expect([null, 1, 3].map(attemptWords)).toEqual([null, null, 'Pokus 3']);
  });

  it.each([
    [null, 'Zlyhalo'],
    ['Vypršal čas', 'Zlyhalo: vypršal čas'],
    ['Agent je v chybovom stave.', 'Zlyhalo: agent je v chybovom stave'],
    ['OpenAI quota exceeded', 'Zlyhalo: OpenAI quota exceeded'],
  ])('gives the reason of a failure %s', (reason, words) => {
    expect(failureWords(reason)).toBe(words);
  });

  it('tells a success from every other ending', () => {
    expect(runStatus('done', null)).toEqual({ tone: 'ok', label: 'Hotové' });
    expect(runStatus('done', 'finished')).toEqual({ tone: 'ok', label: 'Hotové' });
    expect(
      (['stopped', 'cancelled', 'interrupted', 'idle', 'unverified'] as const).map((ending) =>
        runStatus('done', ending),
      ),
    ).toEqual(
      ['Zastavené', 'Zrušené', 'Prerušené', 'Bez práce', 'Výsledok neoverený'].map((label) => ({
        tone: 'off',
        label,
      })),
    );
    expect(runStatus('needsMe', null).label).toBe('Čaká na teba');
    expect(runStatus('working', 'stopped').label).toBe('Pracuje');
  });
});
