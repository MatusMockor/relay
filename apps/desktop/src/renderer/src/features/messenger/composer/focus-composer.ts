const THREAD_COMPOSER = '.cm-thread .cm-cmp textarea';
const COMPOSERS = '.cm-cmp textarea';

export const focusComposer = (): void => {
  [...document.querySelectorAll<HTMLTextAreaElement>(COMPOSERS)].at(-1)?.focus();
};

export const focusThreadComposer = (): void => {
  document.querySelector<HTMLTextAreaElement>(THREAD_COMPOSER)?.focus();
};
