const THREAD = '.cm-thread';
const COMPOSER = '.cm-cmp textarea';

const focusIn = (place: ParentNode | null): void => {
  place?.querySelector<HTMLTextAreaElement>(COMPOSER)?.focus();
};

export const focusThreadComposer = (): void => {
  focusIn(document.querySelector(THREAD));
};

export const focusComposer = (): void => {
  focusIn(document.querySelector(THREAD) ?? document);
};
