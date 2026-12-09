import { withinDeadline } from '../refresh-deadline';
import { REFRESHED, refreshFailed, type RefreshStep } from '../refresh-step';

const blockFor = (ms: number): number => {
  const until = Date.now() + ms;
  let spins = 0;
  while (Date.now() < until) {
    spins += 1;
  }
  return spins;
};

const deadline = (budgetMs: number) => ({ expired: new AbortController().signal, budgetMs });

describe('withinDeadline', () => {
  it('fails a result that arrives after the budget although the timer did not fire yet', async () => {
    const step = await withinDeadline(deadline(50), (): Promise<RefreshStep> => {
      blockFor(80);
      return Promise.resolve(REFRESHED);
    });

    expect(step).toEqual(refreshFailed('timeout'));
  });

  it('fails an error that arrives after the budget as a timeout', async () => {
    const step = await withinDeadline(deadline(50), (): Promise<RefreshStep> => {
      blockFor(80);
      return Promise.reject(new Error('late'));
    });

    expect(step).toEqual(refreshFailed('timeout'));
  });

  it('keeps a result that arrives within the budget', async () => {
    const step = await withinDeadline(deadline(5_000), () => Promise.resolve(REFRESHED));

    expect(step).toEqual(REFRESHED);
  });
});
