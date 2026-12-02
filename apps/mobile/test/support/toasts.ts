import { act, screen } from '@testing-library/react';
import { vi } from 'vitest';
import type { ToastEntry } from '../../src/state/toast-list';
import { showToast, useToastStore } from '../../src/state/toast-store';

export const UNDO = /^Späť: /;
export const OPEN = /^Otvoriť: /;

export const latestToast = (): ToastEntry | null => useToastStore.getState().toasts.at(-1) ?? null;

export const toastText = (): string | null => latestToast()?.message ?? null;

export const toastCards = (): HTMLElement[] => [
  ...document.querySelectorAll<HTMLElement>('.m-toast'),
];

export const toastTexts = (): (string | null)[] =>
  toastCards().map((card) => card.querySelector('span')?.textContent ?? null);

export const undoButtons = (): HTMLElement[] => screen.queryAllByRole('button', { name: UNDO });

export const undoOf = (about: string): HTMLElement =>
  screen.getByRole('button', {
    name: (name) => name.startsWith('Späť: ') && name.endsWith(`, ${about}`),
  });

export const hasUndoOf = (about: string): boolean =>
  undoButtons().some((button) => button.getAttribute('aria-label')?.endsWith(`, ${about}`));

export const undo = (about: string): void => {
  act(() => {
    undoOf(about).click();
  });
};

export const show = (...args: Parameters<typeof showToast>): void => {
  act(() => {
    showToast(...args);
  });
};

export const advanceToasts = (ms: number): void => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};
