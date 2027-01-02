const BAR = '.aw-bars .aw-bar';
const MAIN = '.btn.pri:enabled';
const CONTROL = 'input:enabled, button:enabled';

const controlIn = (bar: Element): HTMLElement | null =>
  bar.querySelector<HTMLElement>(MAIN) ?? bar.querySelector<HTMLElement>(CONTROL);

export const focusDecision = (): void => {
  const bars = [...document.querySelectorAll(BAR)].filter((bar) => controlIn(bar) !== null);
  const current = bars.findIndex((bar) => bar.contains(document.activeElement));
  const bar = bars[(current + 1) % bars.length];
  if (bar === undefined) {
    return;
  }
  bar.scrollIntoView({ block: 'nearest' });
  controlIn(bar)?.focus();
};
