import type { ThreadAction } from '@relay/shared';

export interface Hold {
  readonly released: Promise<void>;
  readonly release: () => void;
}

export const hold = (): Hold => {
  const gate = { open: (): void => undefined };
  const released = new Promise<void>((resolve) => {
    gate.open = resolve;
  });
  return {
    released,
    release: () => {
      gate.open();
    },
  };
};

export const failingOn =
  (type: ThreadAction['type'], message: string) =>
  (action: ThreadAction): Promise<void> =>
    action.type === type ? Promise.reject(new Error(message)) : Promise.resolve();
