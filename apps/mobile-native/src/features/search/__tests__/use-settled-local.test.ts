import { EMPTY_SESSION, mergeLocal, type SearchSession } from '@relay/client';
import { buildDemoState } from '@relay/client/demo';
import type { ThreadSummary } from '@relay/shared';
import { renderHook } from '@testing-library/react-native';
import { useSettledLocal } from '../use-settled-local';

const summaries = (): readonly [ThreadSummary, ThreadSummary] | undefined => {
  const [a, b] = [...buildDemoState(new Date()).threads.values()].map(({ summary }) => summary);
  expect(a).toBeDefined();
  expect(b).toBeDefined();
  if (a === undefined || b === undefined) {
    return undefined;
  }
  return [a, b];
};

interface Props {
  readonly session: SearchSession;
  readonly settled: boolean;
}

const settledLocal = (initial: Props) =>
  renderHook((props: Props) => useSettledLocal(props.session, props.settled), {
    initialProps: initial,
  });

describe('settled local snapshot', () => {
  it('has no snapshot before the local list settles', async () => {
    const pair = summaries();
    if (pair === undefined) {
      return;
    }
    const [a] = pair;
    const hook = await settledLocal({
      session: mergeLocal(EMPTY_SESSION, 'q|0', [a]),
      settled: false,
    });

    expect(hook.result.current).toBeUndefined();
  });

  it('keeps the keys from the moment the local list settled', async () => {
    const pair = summaries();
    if (pair === undefined) {
      return;
    }
    const [a, b] = pair;
    const hook = await settledLocal({
      session: mergeLocal(EMPTY_SESSION, 'q|0', [a]),
      settled: true,
    });

    await hook.rerender({ session: mergeLocal(EMPTY_SESSION, 'q|0', [a, b]), settled: true });

    expect([...(hook.result.current ?? [])]).toEqual([a.id]);
  });

  it('takes a new snapshot for a retry of the same text', async () => {
    const pair = summaries();
    if (pair === undefined) {
      return;
    }
    const [a, b] = pair;
    const hook = await settledLocal({
      session: mergeLocal(EMPTY_SESSION, 'q|0', [a]),
      settled: true,
    });

    await hook.rerender({ session: mergeLocal(EMPTY_SESSION, 'q|1', [a, b]), settled: false });
    expect(hook.result.current).toBeUndefined();
    await hook.rerender({ session: mergeLocal(EMPTY_SESSION, 'q|1', [a, b]), settled: true });

    expect([...(hook.result.current ?? [])]).toEqual([a.id, b.id]);
  });
});
