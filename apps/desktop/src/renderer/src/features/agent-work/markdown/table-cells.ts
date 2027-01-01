import type { Tokens } from 'marked';

const SEPARATOR = /(?<=(?:^|[^\\])(?:\\\\)*)\|/;
const HEAD_LINES = 2;

const cellsIn = (line: string): number => {
  const cells = line.trim().split(SEPARATOR);
  const edges = Number(cells[0]?.trim() === '') + Number(cells.at(-1)?.trim() === '');
  return cells.length - Math.min(edges, cells.length - 1);
};

export const dropsCells = ({ raw, header }: Tokens.Table): boolean =>
  raw
    .trimEnd()
    .split('\n')
    .slice(HEAD_LINES)
    .some((line) => cellsIn(line) > header.length);
