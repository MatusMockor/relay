import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  resetToasts,
  runToastAction,
  showToast,
  showToastLater,
  useToastStore,
} from '../src/state/toast-store';
import { renderMobile } from './support/render-mobile';

const show = (...args: Parameters<typeof showToast>): void => {
  act(() => {
    showToast(...args);
  });
};

const advance = (ms: number): void => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};

const showLater = (...messages: readonly string[]): void => {
  act(() => {
    messages.forEach(showToastLater);
  });
};

const message = (): string | null => useToastStore.getState().toast?.message ?? null;

describe('toasts', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('runs a toast action once', () => {
    renderMobile();
    const run = vi.fn();
    show('Hotovo', { action: { label: 'Späť', run } });
    const button = screen.getByRole('button', { name: 'Späť' });
    act(() => {
      button.click();
      button.click();
    });
    expect(run).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Hotovo')).toBeNull();
  });

  it('never runs the action of a replaced toast', () => {
    renderMobile();
    const oldRun = vi.fn();
    const newRun = vi.fn();
    show('Prvá', { action: { label: 'Späť', run: oldRun } });
    const oldId = useToastStore.getState().toast?.id;
    expect(oldId).toBeDefined();
    const oldButton = screen.getByRole('button', { name: 'Späť' });
    act(() => {
      showToast('Druhá', { action: { label: 'Späť', run: newRun } });
      oldButton.click();
      runToastAction(oldId ?? 0);
    });
    expect(oldRun).not.toHaveBeenCalled();
    expect(newRun).not.toHaveBeenCalled();
    expect(screen.queryByText('Prvá')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Späť' }));
    expect(newRun).toHaveBeenCalledTimes(1);
  });

  it('keeps a toast that its own action shows', () => {
    renderMobile();
    const run = () => {
      showToast('Vrátené');
    };
    show('Hotovo', { action: { label: 'Späť', run } });
    fireEvent.click(screen.getByRole('button', { name: 'Späť' }));
    expect(screen.getByText('Vrátené')).toBeDefined();
  });

  it('closes after five seconds and restarts the time for a new toast', () => {
    vi.useFakeTimers();
    renderMobile();
    show('Prvá');
    advance(4_000);
    show('Druhá');
    advance(4_999);
    expect(screen.getByText('Druhá').closest('[aria-live="polite"]')).not.toBeNull();
    advance(1);
    expect(screen.queryByText('Druhá')).toBeNull();
  });

  it('shares its height with the layout only while it is shown', () => {
    const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(54);
    const shared = () => document.documentElement.style.getPropertyValue('--toast-h');
    renderMobile();
    expect(shared()).toBe('');
    show('Prvá');
    expect(shared()).toBe('54px');
    height.mockReturnValue(96);
    show('Druhá');
    expect(shared()).toBe('96px');
    act(resetToasts);
    expect(shared()).toBe('');
  });

  it('uses the requested duration', () => {
    vi.useFakeTimers();
    renderMobile();
    show('Krátka', { durationMs: 1_000 });
    advance(1_000);
    expect(screen.queryByText('Krátka')).toBeNull();
  });

  it('shows a later message at once when no toast has an action', () => {
    renderMobile();
    show('Prvá');
    act(() => {
      showToastLater('Druhá');
    });
    expect(useToastStore.getState().toast?.message).toBe('Druhá');
  });

  it('shows several later messages in order after a toast with a button expires', () => {
    vi.useFakeTimers();
    renderMobile();
    show('Prvá', { action: { label: 'Späť', run: vi.fn() } });
    showLater('Neskôr 1', 'Neskôr 2');
    advance(4_999);
    expect(message()).toBe('Prvá');
    advance(1);
    expect(message()).toBe('Neskôr 1');
    advance(3_000);
    showLater('Neskôr 3');
    expect(message()).toBe('Neskôr 1');
    advance(2_000);
    expect(message()).toBe('Neskôr 2');
    advance(5_000);
    expect(message()).toBe('Neskôr 3');
    advance(5_000);
    expect(message()).toBeNull();
  });

  it('waits while a toast with a button is replaced by another one', () => {
    vi.useFakeTimers();
    renderMobile();
    const action = { label: 'Späť', run: vi.fn() };
    show('Prvá', { action });
    showLater('Neskôr 1', 'Neskôr 2');
    show('Druhá', { action });
    expect(message()).toBe('Druhá');
    show('Tretia');
    expect(message()).toBe('Tretia');
    advance(5_000);
    expect(message()).toBe('Neskôr 1');
    advance(5_000);
    expect(message()).toBe('Neskôr 2');
    expect(action.run).not.toHaveBeenCalled();
  });

  it('shows the next later message when the action shows nothing', () => {
    vi.useFakeTimers();
    renderMobile();
    const run = vi.fn();
    show('Prvá', { action: { label: 'Späť', run } });
    showLater('Neskôr');
    fireEvent.click(screen.getByRole('button', { name: 'Späť' }));
    expect(run).toHaveBeenCalledTimes(1);
    expect(message()).toBe('Neskôr');
  });

  it.each([
    ['without a button', undefined],
    ['with a button', { label: 'Otvoriť', run: () => undefined }],
  ])('keeps later messages when the action shows a toast %s', (_name, action) => {
    vi.useFakeTimers();
    renderMobile();
    const run = () => {
      showToast('Z akcie', action === undefined ? {} : { action });
    };
    show('Prvá', { action: { label: 'Späť', run } });
    showLater('Neskôr 1', 'Neskôr 2');
    fireEvent.click(screen.getByRole('button', { name: 'Späť' }));
    expect(message()).toBe('Z akcie');
    advance(4_999);
    expect(message()).toBe('Z akcie');
    advance(1);
    expect(message()).toBe('Neskôr 1');
    advance(5_000);
    expect(message()).toBe('Neskôr 2');
    advance(5_000);
    expect(message()).toBeNull();
  });

  it('shows a later message again when another toast interrupts it', () => {
    vi.useFakeTimers();
    renderMobile();
    show('Prvá', { action: { label: 'Späť', run: vi.fn() } });
    showLater('Neskôr 1', 'Neskôr 2');
    advance(5_000);
    expect(message()).toBe('Neskôr 1');
    advance(200);
    show('Chyba akcie', { action: { label: 'Späť', run: vi.fn() } });
    showLater('Neskôr 3');
    expect(message()).toBe('Chyba akcie');
    advance(5_000);
    expect(message()).toBe('Neskôr 1');
    advance(5_000);
    expect(message()).toBe('Neskôr 2');
    advance(5_000);
    expect(message()).toBe('Neskôr 3');
    advance(5_000);
    expect(message()).toBeNull();
  });

  it('forgets later messages on a reset', () => {
    renderMobile();
    show('Prvá', { action: { label: 'Späť', run: vi.fn() } });
    act(() => {
      showToastLater('Neskôr');
      resetToasts();
    });
    expect(useToastStore.getState().toast).toBeNull();
  });
});
