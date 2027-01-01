import { ownEntry } from './own-entry';
import type { ToolItem } from './work-items';

const DETAIL_LIMIT = 20_000;

type Forms = readonly [one: string, few: string, many: string];

const ACTIONS: Readonly<Record<string, { readonly verb: string; readonly forms: Forms }>> = {
  read_file: { verb: 'Prečítal', forms: ['súbor', 'súbory', 'súborov'] },
  write_file: { verb: 'Zapísal', forms: ['súbor', 'súbory', 'súborov'] },
  patch: { verb: 'Upravil', forms: ['súbor', 'súbory', 'súborov'] },
  search_files: { verb: 'Hľadal v súboroch', forms: ['raz', 'razy', 'ráz'] },
  terminal: { verb: 'Spustil', forms: ['príkaz', 'príkazy', 'príkazov'] },
  execute_code: { verb: 'Spustil', forms: ['skript', 'skripty', 'skriptov'] },
  web_search: { verb: 'Hľadal na webe', forms: ['raz', 'razy', 'ráz'] },
  web_extract: { verb: 'Prečítal', forms: ['stránku', 'stránky', 'stránok'] },
  delegate_task: { verb: 'Poveril', forms: ['agenta', 'agentov', 'agentov'] },
};

const formOf = ([one, few, many]: Forms, count: number): string => {
  if (count === 1) {
    return one;
  }
  return count < 5 ? few : many;
};

const counted = (verb: string, forms: Forms, count: number): string =>
  count === 1 ? `${verb} ${formOf(forms, 1)}` : `${verb} ${String(count)} ${formOf(forms, count)}`;

const TOOL_FORMS: Forms = ['nástroj', 'nástroje', 'nástrojov'];

export const stepLabelOf = (tools: readonly ToolItem[], state: ToolItem['state']): string => {
  if (state === 'running') {
    return 'Pracuje';
  }
  const names = new Set(tools.map(({ name }) => name));
  const [only] = names;
  const action = names.size === 1 ? ownEntry(ACTIONS, only) : undefined;
  return action === undefined
    ? counted('Použil', TOOL_FORMS, tools.length)
    : counted(action.verb, action.forms, tools.length);
};

const lineOf = ({ name, context, state }: ToolItem): string => {
  const what = context === '' ? name : `${name}: ${context}`;
  return state === 'failed' ? `${what} (nepodarilo sa)` : what;
};

export const stepDetailOf = (tools: readonly ToolItem[]): string =>
  tools.map(lineOf).join('\n').slice(0, DETAIL_LIMIT);
