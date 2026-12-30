const HELD_KEY = 'Enter';

export const ignoreHeldEnter = (): void => {
  const release = (): void => {
    window.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('keyup', onKeyUp, true);
  };
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== HELD_KEY || !event.repeat) {
      release();
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  const onKeyUp = ({ key }: KeyboardEvent): void => {
    if (key === HELD_KEY) {
      release();
    }
  };
  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('keyup', onKeyUp, true);
};
