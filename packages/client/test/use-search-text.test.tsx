import { useSearchText } from '@relay/client/react';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const SEARCH_DELAY_MS = 200;

const advance = (ms: number): Promise<void> =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('search text', () => {
  it('gives the trimmed text 200 ms after the last change', async () => {
    const { result } = renderHook(useSearchText);
    const write = (text: string) => {
      act(() => {
        result.current.setText(text);
      });
      expect(result.current.text).toBe(text);
    };
    expect(result.current).toMatchObject({ text: '', query: null });
    expect(vi.getTimerCount()).toBe(0);
    write(' w');
    await advance(SEARCH_DELAY_MS - 1);
    write(' web ');
    await advance(SEARCH_DELAY_MS - 1);
    expect(result.current.query).toBeNull();
    await advance(1);
    expect(result.current.query).toBe('web');
    write('web  ');
    expect(result.current.query).toBe('web');
    expect(vi.getTimerCount()).toBe(0);
    write('webu');
    await advance(SEARCH_DELAY_MS - 1);
    write('webu ');
    await advance(SEARCH_DELAY_MS - 1);
    expect(result.current.query).toBeNull();
    await advance(1);
    expect(result.current.query).toBe('webu');
    write('  ');
    expect(result.current.query).toBeNull();
    await advance(SEARCH_DELAY_MS);
    expect(result.current.query).toBeNull();
  });
});
