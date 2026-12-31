export const isControlTarget = (target: EventTarget | null): boolean =>
  target instanceof Element && target.closest('button, a[href]') !== null;

export const isInRightPanel = (target: EventTarget | null): boolean =>
  target instanceof Element && target.closest('#side') !== null;
