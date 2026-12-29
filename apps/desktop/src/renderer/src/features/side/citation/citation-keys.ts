import { hasOpenLayer } from '@relay/ui';
import { isTyping } from '../../keyboard/key-handlers';

export const runCitationKey = (
  event: KeyboardEvent,
  actions: ReadonlyMap<string, () => void>,
): void => {
  if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) {
    return;
  }
  if (event.defaultPrevented || hasOpenLayer() || isTyping(event.target)) {
    return;
  }
  const run = actions.get(event.key.toLowerCase());
  if (run === undefined) {
    return;
  }
  event.preventDefault();
  event.stopPropagation();
  run();
};
