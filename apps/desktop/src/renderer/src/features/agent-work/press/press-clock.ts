type Means = 'pointer' | 'key';

const ACT_KEYS: ReadonlySet<string> = new Set(['Enter', ' ']);

const startedAt: Record<Means, number | null> = { pointer: null, key: null };
let watched: Window | null = null;

const begin = (means: Means): void => {
  startedAt[means] = performance.now();
};

const end = (means: Means): void => {
  const ended = startedAt[means];
  window.setTimeout(() => {
    if (startedAt[means] === ended) {
      startedAt[means] = null;
    }
  });
};

const beginPointer = (): void => {
  begin('pointer');
};

const endPointer = (): void => {
  end('pointer');
};

const beginKey = (event: KeyboardEvent): void => {
  if (!event.repeat && isActKey(event.key)) {
    begin('key');
  }
};

const endKey = (event: KeyboardEvent): void => {
  if (isActKey(event.key) || event.key === 'Meta') {
    end('key');
  }
};

const endAll = (): void => {
  endPointer();
  end('key');
};

export const isActKey = (key: string): boolean => ACT_KEYS.has(key);

export const watchPresses = (): void => {
  if (watched === window) {
    return;
  }
  watched = window;
  window.addEventListener('pointerdown', beginPointer, true);
  window.addEventListener('pointerup', endPointer, true);
  window.addEventListener('pointercancel', endPointer, true);
  window.addEventListener('keydown', beginKey, true);
  window.addEventListener('keyup', endKey, true);
  window.addEventListener('blur', endAll);
};

export const pressStartedAt = (clicks: number): number =>
  startedAt[clicks > 0 ? 'pointer' : 'key'] ?? performance.now();

export const resetPresses = (): void => {
  startedAt.pointer = null;
  startedAt.key = null;
};
