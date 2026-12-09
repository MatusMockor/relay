import type { ToastAction, ToastOptions, ToastStore } from '@relay/client/mobile';

export const back = (
  about: string,
  run: () => void = () => undefined,
): { action: ToastAction } => ({
  action: { label: 'Späť', about: `Hotovo, ${about}`, run },
});

export const longBack = (run: () => void = () => undefined): ToastOptions => ({
  ...back('A', run),
  durationMs: 60_000,
});

export const messagesOf = (store: ToastStore): string[] =>
  store.toasts().map(({ message }) => message);

export const undo = (store: ToastStore, about: string): void => {
  const card = store.toasts().find(({ action }) => action?.about === `Hotovo, ${about}`);
  store.runAction(card?.id ?? 0);
};
