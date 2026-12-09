import { fireEvent, render, screen } from '@testing-library/react-native';
import { DevRefreshTrigger } from '../DevRefreshTrigger';

const LABEL = 'Spustiť synchronizáciu na pozadí o 10 s';

describe('DevRefreshTrigger', () => {
  it('asks the native module for a refresh in 10 s', async () => {
    const delays: number[] = [];

    await render(
      <DevRefreshTrigger
        api={{
          simulateForTesting: (delayMs) => {
            delays.push(delayMs);
            return Promise.resolve();
          },
        }}
      />,
    );
    await fireEvent.press(screen.getByRole('button', { name: LABEL }));

    expect(delays).toEqual([10_000]);
  });

  it('stays hidden when the build cannot simulate a refresh', async () => {
    await render(<DevRefreshTrigger api={{}} />);

    expect(screen.queryByRole('button', { name: LABEL })).toBeNull();
  });
});
