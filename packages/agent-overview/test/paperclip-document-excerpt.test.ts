import { describe, expect, it } from 'vitest';
import { documentExcerpt } from '../src/paperclip/work/document-excerpt';

const TITLE = 'Porovnanie dodávateľov';
const SENTENCE = 'Druhý dodávateľ je **najlacnejší** a dodá tovar do týždňa. ';

describe('the beginning of a Paperclip document', () => {
  it('keeps the heading, the paragraphs and the bold text', () => {
    const body = `## Odporúčanie\n\n${SENTENCE.trim()}\n\nPodrobnosti sú nižšie.`;
    expect(documentExcerpt(body, TITLE)).toBe(body);
  });

  it('leaves out only a first heading equal to the title', () => {
    const body = `# **Porovnanie** dodávateľov\r\n\r\nÚvod.\n\n## ${TITLE}\n\nZáver.`;
    expect(documentExcerpt(body, TITLE)).toBe(`Úvod.\n\n## ${TITLE}\n\nZáver.`);
  });

  it('shows at most four blocks and no heading without its text', () => {
    expect(documentExcerpt('A\n\nB\n\nC\n\nD\n\nE', TITLE)).toBe('A\n\nB\n\nC\n\nD');
    expect(documentExcerpt('A\n\nB\n\nC\n\n## D\n\nE', TITLE)).toBe('A\n\nB\n\nC');
  });

  it.each([
    ['a table', `| A | B |\n| - | - |\n${'| cena | dodávateľ |\n'.repeat(40)}`],
    ['a code block', `\`\`\`\n${'riadok kódu\n\n'.repeat(60)}\`\`\``],
    ['an unfinished code block', `\`\`\`\n${'riadok kódu\n\n'.repeat(2_000)}`],
    ['a second long paragraph', SENTENCE.repeat(12)],
  ])('stops before %s that does not fit', (_name, block) => {
    expect(documentExcerpt(`Úvod.\n\n${block}`, TITLE)).toBe('Úvod.');
  });

  it('shows whole items of a long list', () => {
    const item = `- ${SENTENCE.repeat(2).trim()}\n  - podrobnosť`;
    const excerpt = documentExcerpt(`Úvod.\n\n${`${item}\n`.repeat(20)}`, TITLE);
    expect(excerpt).toBe(`Úvod.\n\n${item}\n${item}`);
  });

  it('shows a longer first paragraph whole and cuts only a very long one between words', () => {
    const whole = SENTENCE.repeat(10).trim();
    expect(documentExcerpt(`## Záver\n\n${whole}`, TITLE)).toBe(`## Záver\n\n${whole}`);
    const excerpt = documentExcerpt(SENTENCE.repeat(40), TITLE);
    expect(excerpt.length).toBeLessThanOrEqual(401);
    expect(SENTENCE.repeat(40).startsWith(`${excerpt.slice(0, -1)} `)).toBe(true);
    expect((excerpt.match(/\*\*/g) ?? []).length % 2).toBe(0);
  });

  it('shows the start of an endless paragraph below the title', () => {
    const excerpt = documentExcerpt(`# ${TITLE}\n\n${'slovo '.repeat(3_000)}`, TITLE);
    expect(excerpt).toMatch(/^(slovo )+slovo…$/);
  });

  it('never cuts a link', () => {
    const text = 'slovo '.repeat(62);
    const body = `${text}[dlhý názov odkazu](https://example.test/cesta) ${'slovo '.repeat(90)}`;
    expect(documentExcerpt(body, TITLE)).toBe(`${text.trim()}…`);
  });

  it('survives an empty, a hostile and a huge document', () => {
    expect(documentExcerpt('', TITLE)).toBe('');
    expect(documentExcerpt(`${'> '.repeat(100_000)}hlboko`, TITLE).length).toBeLessThan(900);
    expect(documentExcerpt('_a_'.repeat(600_000), TITLE).length).toBeLessThan(900);
    expect(documentExcerpt('[a]('.repeat(400_000), TITLE).length).toBeLessThan(900);
  });
});
