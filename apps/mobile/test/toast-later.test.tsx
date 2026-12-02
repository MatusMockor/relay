import { act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetToasts, showToast, showToastLater } from '../src/state/toast-store';
import { renderMobile } from './support/render-mobile';
import { advanceToasts, show, toastTexts, undo } from './support/toasts';

const back = (run: () => void = () => undefined) => ({
  action: { label: 'Späť', about: 'Hotovo, A', run },
  durationMs: 60_000,
});

const showLater = (...messages: readonly string[]): void => {
  act(() => {
    messages.forEach(showToastLater);
  });
};

describe('later toasts', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    renderMobile();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('replace a toast without a button at once', () => {
    show('Prvá');
    showLater('Neskôr');
    expect(toastTexts()).toEqual(['Neskôr']);
  });

  it('appear at once next to a card with a button, in order, each for its full time', () => {
    show('Prvá', back());
    showLater('Neskôr 1', 'Neskôr 2');
    expect(toastTexts()).toEqual(['Prvá', 'Neskôr 1']);
    advanceToasts(3_000);
    showLater('Neskôr 3');
    show('Druhá', back());
    advanceToasts(1_999);
    expect(toastTexts()).toEqual(['Prvá', 'Neskôr 1', 'Druhá']);
    advanceToasts(1);
    expect(toastTexts()).toEqual(['Prvá', 'Druhá', 'Neskôr 2']);
    advanceToasts(5_000);
    expect(toastTexts()).toEqual(['Prvá', 'Druhá', 'Neskôr 3']);
    advanceToasts(5_000);
    expect(toastTexts()).toEqual(['Prvá', 'Druhá']);
  });

  it.each([
    [
      'another toast',
      () => {
        show('Chyba');
      },
    ],
    [
      'the toast of an action',
      () => {
        show(
          'Karta',
          back(() => {
            showToast('Chyba');
          }),
        );
        undo('A');
      },
    ],
  ])('start again after %s interrupts them', (_name, interrupt) => {
    showLater('Neskôr 1', 'Neskôr 2');
    advanceToasts(4_900);
    interrupt();
    expect(toastTexts()).toEqual(['Chyba']);
    advanceToasts(4_999);
    expect(toastTexts()).toEqual(['Chyba']);
    advanceToasts(1);
    expect(toastTexts()).toEqual(['Neskôr 1']);
    advanceToasts(4_999);
    expect(toastTexts()).toEqual(['Neskôr 1']);
    advanceToasts(1);
    expect(toastTexts()).toEqual(['Neskôr 2']);
    advanceToasts(5_000);
    expect(toastTexts()).toEqual([]);
  });

  it('keep waiting when several toasts interrupt them', () => {
    showLater('Neskôr 1');
    show('Chyba 1');
    advanceToasts(3_000);
    show('Chyba 2');
    advanceToasts(4_999);
    expect(toastTexts()).toEqual(['Chyba 2']);
    advanceToasts(1);
    expect(toastTexts()).toEqual(['Neskôr 1']);
  });

  it('appear at once when a card replaces the message that interrupted them', () => {
    showLater('Neskôr');
    show('Vrátené', { key: 'vlákno' });
    expect(toastTexts()).toEqual(['Vrátené']);
    show('Hotovo', { ...back(), key: 'vlákno' });
    expect(toastTexts()).toEqual(['Hotovo', 'Neskôr']);
    advanceToasts(5_000);
    expect(toastTexts()).toEqual(['Hotovo']);
  });

  it('are forgotten on a reset', () => {
    showLater('Neskôr 1', 'Neskôr 2');
    act(resetToasts);
    expect(toastTexts()).toEqual([]);
    advanceToasts(10_000);
    expect(toastTexts()).toEqual([]);
  });
});
