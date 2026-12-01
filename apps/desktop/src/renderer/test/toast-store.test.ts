import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  closeUndo,
  dismissToast,
  FAILURE_TOAST_MS,
  resetToasts,
  settleToast,
  showFailure,
  showToast,
  undoLast,
  useToastStore,
} from '../src/state/toast-store';

const message = () => useToastStore.getState().toast?.message ?? null;
const failure = () => useToastStore.getState().failure?.message ?? null;

describe('toast store', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetToasts();
  });
  afterEach(() => {
    resetToasts();
    vi.useRealTimers();
  });

  it('keeps a failure for at least 15 seconds whatever else is shown', () => {
    expect(FAILURE_TOAST_MS).toBeGreaterThanOrEqual(15_000);
    showFailure('Odoslanie zlyhalo');
    showToast('Hotovo', { undo: () => undefined });
    const sending = showToast('Odosiela sa');
    settleToast(sending, 'Odoslané');
    expect(message()).toBe('Odoslané');
    vi.advanceTimersByTime(FAILURE_TOAST_MS - 1);
    expect(failure()).toBe('Odoslanie zlyhalo');
    vi.advanceTimersByTime(1);
    expect(failure()).toBeNull();
  });

  it('gives a newer failure its full time', () => {
    showFailure('Prvá chyba');
    vi.advanceTimersByTime(FAILURE_TOAST_MS - 1_000);
    showFailure('Druhá chyba');
    vi.advanceTimersByTime(FAILURE_TOAST_MS - 1);
    expect(failure()).toBe('Druhá chyba');
  });

  it('settles only its own toast or an empty slot', () => {
    const first = showToast('Odosiela sa A');
    const second = showToast('Odosiela sa B', { undo: () => undefined, ms: 5_000 });
    settleToast(first, 'Odoslané A');
    dismissToast(first);
    expect(useToastStore.getState().toast).toMatchObject({ id: second, undo: true });
    vi.advanceTimersByTime(5_000);
    settleToast(first, 'Odoslané A');
    expect(message()).toBe('Odoslané A');
  });

  it('keeps a pending toast until it is settled and then expires it', () => {
    const sending = showToast('Odosiela sa', { ms: null });
    vi.advanceTimersByTime(10 * 60_000);
    expect(message()).toBe('Odosiela sa');
    settleToast(sending, 'Odoslané');
    vi.advanceTimersByTime(3_000);
    expect(message()).toBeNull();
  });

  it('does not let the timer of an older toast remove a pending one', () => {
    showToast('Hotovo');
    showToast('Odosiela sa', { ms: null });
    vi.advanceTimersByTime(10 * 60_000);
    expect(message()).toBe('Odosiela sa');
  });

  it('stops offering a closed undo without falling back to an older action', () => {
    const undone: string[] = [];
    showToast('Hotovo', { undo: () => undone.push('older') });
    const sending = showToast('Odosiela sa', { undo: () => undone.push('send') });
    closeUndo(sending);
    expect(useToastStore.getState().toast).toMatchObject({ message: 'Odosiela sa', undo: false });
    undoLast();
    expect(message()).toBe('Už sa nedá vrátiť');
    expect(undone).toEqual([]);
  });
});
