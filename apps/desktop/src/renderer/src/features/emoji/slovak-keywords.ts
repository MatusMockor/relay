import food from './data/slovak-keywords/food.json';
import nature from './data/slovak-keywords/nature.json';
import people from './data/slovak-keywords/people.json';
import signs from './data/slovak-keywords/signs.json';
import things from './data/slovak-keywords/things.json';

export const slovakKeywords: ReadonlyMap<string, readonly string[]> = new Map(
  [people, nature, food, things, signs].flatMap((part) => Object.entries<string[]>(part)),
);

export const slovakKeywordsOf = (name: string): readonly string[] => slovakKeywords.get(name) ?? [];
