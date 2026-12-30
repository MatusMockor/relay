import {
  ComponentType,
  type APIMessageTopLevelComponent,
  type APISelectMenuOption,
} from '@discordjs/core';
import { optionPage, pageOfIndex, pageValue } from '../picker/paging';
import { clip, plainText, singleLine } from '../text/markdown';
import { actionRow, textBlock } from './components';

export const OPTION_TEXT_LIMIT = 100;
const SELECTED_TEXT_LIMIT = 100;

export interface FieldOption {
  value: string;
  label: string;
  description: string | null;
}

export interface SelectFieldInput {
  customId: string;
  title: string;
  placeholder: string;
  emptyText: string;
  options: FieldOption[];
  selected: string | null;
  page: number | undefined;
}

const optionText = (text: string): string => clip(singleLine(text), OPTION_TEXT_LIMIT);

const toMenuOption = (option: FieldOption, selected: string | null): APISelectMenuOption => {
  const label = optionText(option.label);
  const menuOption: APISelectMenuOption = {
    label: label === '' ? '(bez názvu)' : label,
    value: option.value,
    default: option.value === selected,
  };
  if (option.description === null) {
    return menuOption;
  }
  return { ...menuOption, description: optionText(option.description) };
};

const pageOption = (label: string, page: number | null): APISelectMenuOption[] =>
  page === null ? [] : [{ label, value: pageValue(page) }];

const heading = (title: string, hidden: FieldOption | undefined): string => {
  if (hidden === undefined) {
    return `**${title}**`;
  }
  return `**${title}**\nVybrané: ${plainText(hidden.label, SELECTED_TEXT_LIMIT)}`;
};

export const selectField = (input: SelectFieldInput): APIMessageTopLevelComponent[] => {
  const { options, selected } = input;
  if (options.length === 0) {
    return [textBlock(`**${input.title}**\n${input.emptyText}`)];
  }
  const selectedIndex = options.findIndex(({ value }) => value === selected);
  const page = optionPage(options, input.page ?? pageOfIndex(Math.max(selectedIndex, 0)));
  const isVisible = page.items.some(({ value }) => value === selected);
  return [
    textBlock(heading(input.title, isVisible ? undefined : options[selectedIndex])),
    actionRow([
      {
        type: ComponentType.StringSelect,
        custom_id: input.customId,
        placeholder: input.placeholder,
        min_values: 1,
        max_values: 1,
        options: [
          ...pageOption('Predchádzajúce...', page.previous),
          ...page.items.map((option) => toMenuOption(option, selected)),
          ...pageOption('Ďalšie...', page.next),
        ],
      },
    ]),
  ];
};
