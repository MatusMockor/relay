export type CompletionAction<Option> =
  | { readonly kind: 'move'; readonly active: number }
  | { readonly kind: 'pick'; readonly option: Option }
  | { readonly kind: 'close' };

const MOVES: Readonly<Record<string, number>> = { ArrowDown: 1, ArrowUp: -1 };

export const completionAction = <Option>(
  key: string,
  active: number,
  { options }: { readonly options: readonly Option[] },
): CompletionAction<Option> | null => {
  if (key === 'Escape') {
    return { kind: 'close' };
  }
  const option = options[active];
  if ((key === 'Enter' || key === 'Tab') && option !== undefined) {
    return { kind: 'pick', option };
  }
  const move = MOVES[key];
  if (move === undefined) {
    return null;
  }
  return { kind: 'move', active: (active + move + options.length) % options.length };
};
