export type Paragraph = readonly string[];

const QUOTE = /^(?:>\s?)+/;

const isQuoted = (line: string): boolean => line.startsWith('>');

export const paragraphsOf = (text: string, quoted: boolean): readonly Paragraph[] =>
  text
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((block) =>
      block
        .split('\n')
        .filter((line) => isQuoted(line) === quoted)
        .map((line) => (quoted ? line.replace(QUOTE, '') : line)),
    )
    .filter((lines) => lines.some((line) => line.trim() !== ''));
