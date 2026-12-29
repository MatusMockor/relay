const CHARACTERS = Array.from('0123456789abcdefghijklmnopqrstuvwxyz');
const WORD_BREAKS = /[^\p{L}\p{N}]+/u;
const MAX_QUERY_LENGTH = 200;
const MAX_QUERIES = 60;

const wordsOf = (text: string): string[] => text.toLowerCase().split(WORD_BREAKS);

const isQuery = (text: string): boolean => text !== '' && text.length <= MAX_QUERY_LENGTH;

export class ModelQueries {
  private readonly asked = new Set<string>();

  next(knownTexts: readonly string[]): string | null {
    if (this.asked.size >= MAX_QUERIES) {
      return null;
    }
    const candidates = [...knownTexts.flatMap(wordsOf).filter(isQuery), ...CHARACTERS];
    return candidates.find((query) => !this.asked.has(query)) ?? null;
  }

  begin(query: string): void {
    this.asked.add(query);
  }

  cancel(query: string): void {
    this.asked.delete(query);
  }
}
