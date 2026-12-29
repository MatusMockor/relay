import data from './data/slovak-keywords.json';

const keywords = new Map<string, readonly string[]>(Object.entries(data));

export const slovakKeywordsOf = (name: string): readonly string[] => keywords.get(name) ?? [];
