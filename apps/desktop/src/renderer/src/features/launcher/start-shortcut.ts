const START_PLACES =
  '[role="dialog"], input, select, textarea, [role="radio"], [data-launch-start]';

const startsLaunch = (target: EventTarget | null): boolean =>
  target instanceof Element && target.matches(START_PLACES);

export const handleStartShortcut = (event: KeyboardEvent, start: (() => void) | null): boolean => {
  if (event.key !== 'Enter' || !(event.metaKey || event.ctrlKey)) {
    return false;
  }
  if (!startsLaunch(event.target)) {
    return false;
  }
  event.preventDefault();
  if (!event.repeat) {
    start?.();
  }
  return true;
};
