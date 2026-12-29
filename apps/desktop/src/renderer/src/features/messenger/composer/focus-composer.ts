const COMPOSERS = '.cm-cmp textarea';

export const focusComposer = (): void => {
  [...document.querySelectorAll<HTMLTextAreaElement>(COMPOSERS)].at(-1)?.focus();
};
