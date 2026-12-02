import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  closeToast,
  closeToastOf,
  resetToasts,
  runToastAction,
  showToast,
} from '../src/state/toast-store';
import { renderMobile } from './support/render-mobile';
import { advanceToasts, latestToast, show, toastCards, toastTexts, undo } from './support/toasts';

const back = (about: string, run: () => void = () => undefined) => ({
  action: { label: 'Späť', about: `Hotovo, ${about}`, run },
});

describe('toasts', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('runs a toast action once', () => {
    renderMobile();
    const run = vi.fn();
    show('Hotovo', back('A', run));
    const button = screen.getByRole('button', { name: 'Späť: Hotovo, A' });
    expect(button.textContent).toBe('Späť');
    act(() => {
      button.click();
      button.click();
    });
    expect(run).toHaveBeenCalledTimes(1);
    expect(toastTexts()).toEqual([]);
  });

  it('keeps cards with a button in order, the newest last, each with its own time', () => {
    vi.useFakeTimers();
    renderMobile();
    show('Prvá', back('A'));
    advanceToasts(2_000);
    show('Druhá', { ...back('B'), durationMs: 10_000 });
    advanceToasts(1_000);
    show('Správa');
    expect(toastTexts()).toEqual(['Prvá', 'Druhá', 'Správa']);
    advanceToasts(1_999);
    expect(toastTexts()).toEqual(['Prvá', 'Druhá', 'Správa']);
    advanceToasts(1);
    expect(toastTexts()).toEqual(['Druhá', 'Správa']);
    advanceToasts(3_000);
    expect(toastTexts()).toEqual(['Druhá']);
    advanceToasts(3_999);
    expect(toastTexts()).toEqual(['Druhá']);
    advanceToasts(1);
    expect(toastTexts()).toEqual([]);
  });

  it('runs only the action that was tapped, in any order', () => {
    renderMobile();
    const runs: string[] = [];
    ['A', 'B', 'C'].forEach((about) => {
      show(
        about,
        back(about, () => {
          runs.push(about);
        }),
      );
    });
    undo('B');
    undo('A');
    expect(runs).toEqual(['B', 'A']);
    expect(toastTexts()).toEqual(['C']);
  });

  it('never runs the action of a replaced or closed toast', () => {
    renderMobile();
    const oldRun = vi.fn();
    show('Prvá', { ...back('A', oldRun), key: 'vlákno' });
    const id = latestToast()?.id ?? 0;
    expect(id).toBeGreaterThan(0);
    const oldButton = screen.getByRole('button', { name: 'Späť: Hotovo, A' });
    act(() => {
      showToast('Druhá', { ...back('B'), key: 'vlákno' });
      oldButton.click();
      runToastAction(id);
      closeToast(id);
    });
    expect(oldRun).not.toHaveBeenCalled();
    expect(toastTexts()).toEqual(['Druhá']);
  });

  it('replaces only the card with the same key, also without a button', () => {
    renderMobile();
    show('Prvá', { ...back('A'), key: 'a' });
    show('Druhá', { ...back('B'), key: 'b' });
    show('Mail', back('C'));
    show('Vrátené', { key: 'a' });
    expect(toastTexts()).toEqual(['Druhá', 'Mail', 'Vrátené']);
    show('Hotovo', { ...back('A'), key: 'a' });
    expect(toastTexts()).toEqual(['Druhá', 'Mail', 'Hotovo']);
    act(() => {
      closeToastOf('b');
    });
    expect(toastTexts()).toEqual(['Mail', 'Hotovo']);
  });

  it('keeps at most three cards with a button, but never closes a pinned one', () => {
    renderMobile();
    const pinned = { pinned: true } as const;
    ['1', '2', '3'].forEach((name) => {
      show(name, back(name));
    });
    show('Správa');
    expect(toastTexts()).toEqual(['1', '2', '3', 'Správa']);
    show('Mail 1', { ...back('m1'), ...pinned });
    expect(toastTexts()).toEqual(['2', '3', 'Správa', 'Mail 1']);
    show('4', back('4'));
    show('5', back('5'));
    expect(toastTexts()).toEqual(['Správa', 'Mail 1', '4', '5']);
    ['Mail 2', 'Mail 3', 'Mail 4'].forEach((name) => {
      show(name, { ...back(name), ...pinned });
    });
    expect(toastTexts()).toEqual(['Správa', 'Mail 1', 'Mail 2', 'Mail 3', 'Mail 4']);
    show('6', back('6'));
    show('7', back('7'));
    expect(toastTexts()).toEqual(['Správa', 'Mail 1', 'Mail 2', 'Mail 3', 'Mail 4', '7']);
  });

  it('adds a card without touching the other ones', () => {
    renderMobile();
    show('Prvá', back('A'));
    show('Druhá', back('B'));
    const region = document.querySelector('.m-toasts');
    expect(region?.getAttribute('aria-live')).toBe('polite');
    expect(region?.getAttribute('aria-atomic')).toBe('false');
    expect(region?.getAttribute('aria-relevant')).toBe('additions');
    const changes: MutationRecord[] = [];
    const observer = new MutationObserver(() => undefined);
    const cards = toastCards();
    observer.observe(region ?? document.body, {
      attributes: true,
      characterData: true,
      childList: true,
      subtree: true,
    });
    show('Tretia');
    changes.push(...observer.takeRecords());
    observer.disconnect();
    expect(toastCards().slice(0, 2)).toEqual(cards);
    expect(changes).toHaveLength(1);
    expect(changes[0]?.removedNodes).toHaveLength(0);
    expect([...(changes[0]?.addedNodes ?? [])]).toEqual([toastCards()[2]]);
  });

  it('closes after five seconds and restarts the time for a new toast without a button', () => {
    vi.useFakeTimers();
    renderMobile();
    show('Prvá');
    advanceToasts(4_000);
    show('Druhá');
    expect(toastTexts()).toEqual(['Druhá']);
    advanceToasts(4_999);
    expect(screen.getByText('Druhá').closest('[aria-live="polite"]')).not.toBeNull();
    advanceToasts(1);
    expect(toastTexts()).toEqual([]);
  });

  it('shares the height of the whole stack only while it is shown', () => {
    const measured: Element[] = [];
    const height = { value: 54 };
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      measured.push(this);
      return height.value;
    });
    const shared = () => document.documentElement.style.getPropertyValue('--toast-h');
    renderMobile();
    expect(shared()).toBe('');
    show('Prvá', back('A'));
    expect(shared()).toBe('54px');
    height.value = 116;
    show('Druhá', back('B'));
    expect(shared()).toBe('116px');
    expect(new Set(measured)).toEqual(new Set([document.querySelector('.m-toasts')]));
    height.value = 54;
    undo('A');
    expect(shared()).toBe('54px');
    act(resetToasts);
    expect(shared()).toBe('');
  });

  it('forgets everything on a reset, and an old time closes nothing', () => {
    vi.useFakeTimers();
    renderMobile();
    const run = vi.fn();
    show('Prvá', { ...back('A', run), pinned: true });
    const button = screen.getByRole('button', { name: 'Späť: Hotovo, A' });
    advanceToasts(3_000);
    act(resetToasts);
    expect(vi.getTimerCount()).toBe(0);
    show('Druhá', back('B'));
    fireEvent.click(button);
    advanceToasts(4_999);
    expect(run).not.toHaveBeenCalled();
    expect(toastTexts()).toEqual(['Druhá']);
    advanceToasts(1);
    expect(toastTexts()).toEqual([]);
  });
});
