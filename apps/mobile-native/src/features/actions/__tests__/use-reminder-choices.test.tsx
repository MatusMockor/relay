import { act, renderHook } from '@testing-library/react-native';
import { useReminderChoices } from '../use-reminder-choices';

const systemNow = (): Date => new Date();

const tomorrowMorningOf = (choices: readonly { label: string; date: Date }[]): number | null =>
  choices.find(({ label }) => label === 'Zajtra ráno')?.date.getDate() ?? null;

describe('useReminderChoices', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('moves the choices to the new day at midnight', async () => {
    jest.useFakeTimers({ now: new Date(2026, 11, 7, 23, 59, 30) });
    const { result } = await renderHook(() => useReminderChoices(systemNow));

    expect(tomorrowMorningOf(result.current)).toBe(8);

    await act(() => {
      jest.advanceTimersByTime(60_000);
    });

    expect(tomorrowMorningOf(result.current)).toBe(9);
  });
});
