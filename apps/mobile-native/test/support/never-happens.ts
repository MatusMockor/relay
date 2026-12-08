import { waitFor } from '@testing-library/react-native';

export const STALE_WAIT = { timeout: 600, interval: 25 };

export const expectNeverHappens = async (
  happened: () => boolean,
  wait: typeof STALE_WAIT = STALE_WAIT,
): Promise<void> => {
  await expect(
    waitFor(() => {
      expect(happened()).toBe(true);
    }, wait),
  ).rejects.toMatchObject({ matcherResult: { name: 'toBe', actual: false, expected: true } });
};
