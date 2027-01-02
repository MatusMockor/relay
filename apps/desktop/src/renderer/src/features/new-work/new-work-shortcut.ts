import { IS_MAC, MOD } from '../../lib/platform-keys';

export const NEW_WORK_KEYS: readonly string[] = [`${MOD}⇧N`];

export const isNewWorkShortcut = (event: KeyboardEvent): boolean => {
  const mod = IS_MAC ? event.metaKey : event.ctrlKey;
  return (
    mod &&
    event.shiftKey &&
    !event.altKey &&
    !event.repeat &&
    (event.code === 'KeyN' || event.key.toLowerCase() === 'n')
  );
};
