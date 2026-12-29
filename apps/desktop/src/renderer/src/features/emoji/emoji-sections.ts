import type { CustomEmoji } from './custom-emoji';
import {
  allOptions,
  categoryOptions,
  customOptions,
  type EmojiOption,
  optionNamed,
} from './emoji-options';
import { searchEmoji } from './emoji-search';
import { EMOJI_CATEGORIES, type EmojiCategory } from './standard-emoji';

export type EmojiSectionId = 'recent' | 'custom' | 'results' | EmojiCategory;

export interface EmojiSection {
  readonly id: EmojiSectionId;
  readonly options: readonly EmojiOption[];
}

export const SECTION_LABELS: Readonly<Record<EmojiSectionId, string>> = {
  recent: 'Naposledy použité',
  custom: 'Vlastné emoji',
  results: 'Výsledky hľadania',
  smileys: 'Smajlíky a emócie',
  people: 'Ľudia a gestá',
  nature: 'Zvieratá a príroda',
  food: 'Jedlo a nápoje',
  travel: 'Cestovanie a miesta',
  activities: 'Aktivity',
  objects: 'Predmety',
  symbols: 'Symboly',
  flags: 'Vlajky',
};

export const browseSections = (
  customEmoji: readonly CustomEmoji[],
  recent: readonly string[],
): readonly EmojiSection[] => {
  const recentOptions = recent.flatMap((name) => optionNamed(name, customEmoji) ?? []);
  const sections: readonly EmojiSection[] = [
    { id: 'recent', options: recentOptions },
    { id: 'custom', options: customOptions(customEmoji) },
    ...EMOJI_CATEGORIES.map((id) => ({ id, options: categoryOptions(id, customEmoji) })),
  ];
  return sections.filter((section) => section.options.length > 0);
};

export const resultSections = (
  customEmoji: readonly CustomEmoji[],
  query: string,
): readonly EmojiSection[] => {
  const options = searchEmoji(allOptions(customEmoji), query);
  return options.length === 0 ? [] : [{ id: 'results', options }];
};
