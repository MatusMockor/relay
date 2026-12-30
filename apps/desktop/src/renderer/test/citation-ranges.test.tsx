// @vitest-environment jsdom
import { CHAT_QUOTE_CONTEXT } from '@relay/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { citationOfRange, rangeOfSpan } from '../src/features/side/citation/answer-range';
import { type AnswerCitation, citationAt } from '../src/features/side/citation/citation';
import { locateCitation } from '../src/features/side/citation/locate-citation';
import { stepOfKey, stepSelection } from '../src/features/side/citation/step-selection';
import { toolbarPosition } from '../src/features/side/citation/toolbar-position';

const LINK = 'Faktúra za november od dodávateľa';
const SHOWN = `Pozri ${LINK} a potom odpíš Jane.`;

const mount = (html: string): HTMLElement => {
  document.body.innerHTML = `<div id="log">${html}</div>`;
  const log = document.getElementById('log');
  expect(log).not.toBeNull();
  return log as HTMLElement;
};

const answer = (id: number, inner: string, refs = ''): string =>
  `<div data-answer-turn="${String(id)}"><div class="ans"><span class="ans-text">${inner}</span>${refs}</div></div>`;

const LINKED = `<span>Pozri </span><button>${LINK}</button><span> a potom odpíš Jane.</span>`;

const textRoot = (log: HTMLElement, index = 0): Element => {
  const root = log.querySelectorAll('.ans-text')[index];
  expect(root).toBeDefined();
  return root as Element;
};

const cite = (displayed: string, text: string, from = 0): AnswerCitation => {
  const start = displayed.indexOf(text, from);
  const citation = citationAt(1, displayed, { start, end: start + text.length });
  expect(citation).not.toBeNull();
  return citation as AnswerCitation;
};

describe('answer citations', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('counts offsets in the displayed text after a thread link', () => {
    const log = mount(answer(7, LINKED));
    const start = SHOWN.indexOf('odpíš Jane');
    const range = rangeOfSpan(textRoot(log), { start, end: start + 'odpíš Jane'.length });

    expect(range.toString()).toBe('odpíš Jane');
    expect(citationOfRange(log, range)).toEqual({
      turnId: 7,
      text: 'odpíš Jane',
      start,
      end: start + 'odpíš Jane'.length,
      before: SHOWN.slice(start - CHAT_QUOTE_CONTEXT, start),
      after: '.',
    });
  });

  it('cites a selection that starts in the text and ends inside the link', () => {
    const log = mount(answer(1, LINKED));
    const range = rangeOfSpan(textRoot(log), { start: 0, end: 'Pozri Faktúra'.length });

    expect(citationOfRange(log, range)).toMatchObject({ text: 'Pozri Faktúra', start: 0 });
  });

  it('trims the whitespace around the selection and moves the offsets', () => {
    expect(citationAt(1, 'Jeden dva tri', { start: 5, end: 10 })).toMatchObject({
      text: 'dva',
      start: 6,
      end: 9,
      before: 'Jeden ',
      after: ' tri',
    });
    expect(citationAt(1, 'a   b', { start: 1, end: 4 })).toBeNull();
  });

  it('never cuts an emoji in half at the edge of the context', () => {
    const displayed = `${'😀'.repeat(20)}x cieľ y${'😀'.repeat(20)}`;
    const citation = cite(displayed, 'cieľ');

    expect(citation.before).toBe(`${'😀'.repeat(15)}x `);
    expect(citation.after).toBe(` y${'😀'.repeat(15)}`);
  });

  it('accepts a selection whose end lands right behind the answer', () => {
    const log = mount(`${answer(1, 'Prvý riadok.')}<div id="foot">pätička</div>`);
    const range = document.createRange();
    range.setStart(textRoot(log), 0);
    range.setEnd(document.getElementById('foot') ?? log, 0);

    expect(citationOfRange(log, range)).toMatchObject({ text: 'Prvý riadok.', end: 12 });
  });

  it('refuses a selection over two answers, over related threads or outside an answer', () => {
    const refs = '<div class="ans-refs"><button>Iné vlákno</button></div>';
    const log = mount(`<p>Otázka</p>${answer(1, 'Prvá', refs)}${answer(2, 'Druhá')}`);
    const across = document.createRange();
    across.setStart(textRoot(log), 0);
    across.setEnd(textRoot(log, 1), 1);
    const related = document.createRange();
    related.selectNodeContents(log.querySelector('.ans-refs') ?? log);
    const question = document.createRange();
    question.selectNodeContents(log.querySelector('p') ?? log);

    expect([across, related, question].map((range) => citationOfRange(log, range))).toEqual([
      null,
      null,
      null,
    ]);
  });

  it('finds the cited occurrence again after the link in front of it changed length', () => {
    const before = 'V Stará faktúra je suma 10 eur. Druhá suma je 20 eur.';
    const now = before.replace('Stará faktúra', 'Nový a oveľa dlhší predmet');
    const citation = cite(before, 'suma', before.indexOf('Druhá'));

    expect(locateCitation(before, citation)).toEqual({ start: citation.start, end: citation.end });
    const found = locateCitation(now, citation);
    expect(found?.start).toBe(now.lastIndexOf('suma'));
  });

  it('falls back to the surrounding text when the cited link got a new subject', () => {
    const citation = cite(SHOWN, LINK);
    const now = 'Pozri Nový predmet a potom odpíš Jane.';
    const found = locateCitation(now, citation);

    expect(now.slice(found?.start, found?.end)).toBe('Nový predmet');
    expect(locateCitation('Niečo úplne iné', citation)).toBeNull();
  });

  it('steps over words and lines with the keyboard', () => {
    const text = 'Dnes ťa čaká:\n1. Faktúra';
    const step = (key: string, shift: boolean, from: ReturnType<typeof stepSelection>) => {
      const parsed = stepOfKey(key, shift);
      expect(parsed).not.toBeNull();
      return parsed === null ? null : stepSelection(text, from, parsed);
    };
    const shown = (span: ReturnType<typeof stepSelection>) => text.slice(span?.start, span?.end);
    const first = step('ArrowRight', false, null);
    const second = step('ArrowRight', false, first);
    const wider = step('ArrowRight', true, second);

    expect([first, second, wider].map(shown)).toEqual(['Dnes', 'ťa', 'ťa čaká']);
    expect(shown(step('ArrowLeft', true, wider))).toBe('ťa');
    expect(shown(step('ArrowLeft', false, second))).toBe('Dnes');
    expect(shown(step('ArrowDown', false, second))).toBe('1. Faktúra');
    expect(shown(step('ArrowDown', true, second))).toBe('ťa čaká:');
    expect(stepOfKey('x', false)).toBeNull();
  });

  it('keeps the toolbar inside the pane and hides it when the text is scrolled away', () => {
    const pane = { left: 100, right: 420, top: 0, bottom: 600 };
    const log = { ...pane, top: 50, bottom: 400 };
    const at = (top: number, bottom: number, left = 110, right = 130) =>
      toolbarPosition({ left, right, top, bottom }, log, pane);

    expect(at(200, 220)).toEqual({ left: 8, top: 162 });
    expect(at(55, 75)).toEqual({ left: 8, top: 81 });
    expect(at(200, 220, 400, 418)?.left).toBe(76);
    expect(at(10, 40)).toBeNull();
    expect(at(410, 440)).toBeNull();
  });
});
