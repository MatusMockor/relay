const CHARACTERS = Array.from('0123456789abcdefghijklmnopqrstuvwxyz');
const WORD_BREAKS = /[^\p{L}\p{N}]+/u;
const MAX_TERMS = 3;
const MAX_QUERY_LENGTH = 200;

const LEVELS = ['wanted', 'words', 'characters', 'refinements'] as const;
type Level = (typeof LEVELS)[number];

const wordsOf = (text: string): string[] =>
  text
    .toLowerCase()
    .split(WORD_BREAKS)
    .filter((word) => word !== '');

export class ModelQueries {
  private readonly seen = new Set<string>();
  private readonly waiting: Record<Level, string[]> = {
    wanted: [],
    words: [],
    characters: [],
    refinements: [],
  };

  constructor() {
    this.add('characters', CHARACTERS);
  }

  get isEmpty(): boolean {
    return LEVELS.every((name) => this.waiting[name].length === 0);
  }

  want(models: readonly string[]): void {
    this.add('wanted', models);
  }

  learn(texts: readonly string[]): void {
    this.add('words', texts.flatMap(wordsOf));
  }

  refine(query: string): void {
    const terms = query.split(' ');
    if (terms.length >= MAX_TERMS) {
      return;
    }
    const narrower = CHARACTERS.map((character) =>
      query.includes(character) ? character.repeat(2) : character,
    );
    this.add(
      'refinements',
      narrower.map((term) => [...terms, term].toSorted().join(' ')),
    );
  }

  next(): string | null {
    const level = LEVELS.find((name) => this.waiting[name].length > 0);
    return level === undefined ? null : (this.waiting[level].shift() ?? null);
  }

  putBack(query: string): void {
    this.waiting.wanted.unshift(query);
  }

  private add(level: Level, queries: readonly string[]): void {
    for (const query of queries) {
      if (query.length > 0 && query.length <= MAX_QUERY_LENGTH && !this.seen.has(query)) {
        this.seen.add(query);
        this.waiting[level].push(query);
      }
    }
  }
}
