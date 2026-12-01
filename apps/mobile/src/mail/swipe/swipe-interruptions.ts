export const isSwipeBlocked = (surface: HTMLElement): boolean =>
  document.visibilityState === 'hidden' || surface.closest('[inert], [hidden]') !== null;

export const watchInterruptions = (
  surface: HTMLElement,
  signal: AbortSignal,
  onInterrupt: () => void,
): void => {
  const check = (): void => {
    if (!isSwipeBlocked(surface)) {
      return;
    }
    onInterrupt();
  };
  const observer = new MutationObserver(check);
  observer.observe(document.body, {
    attributes: true,
    attributeFilter: ['inert', 'hidden'],
    subtree: true,
  });
  signal.addEventListener('abort', () => {
    observer.disconnect();
  });
  document.addEventListener('visibilitychange', check, { signal });
  window.addEventListener('blur', onInterrupt, { signal });
};
