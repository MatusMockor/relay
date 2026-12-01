import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { runToastAction, showToast, useToastStore } from '../src/state/toast-store';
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

describe('toasts', () => {
  afterEach(() => {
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

  it('uses the requested duration', () => {
    vi.useFakeTimers();
    renderMobile();
    show('Krátka', { durationMs: 1_000 });
    advance(1_000);
    expect(screen.queryByText('Krátka')).toBeNull();
  });
});
