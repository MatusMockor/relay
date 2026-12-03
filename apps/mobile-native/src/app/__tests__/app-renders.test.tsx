import { createDemoMailClient } from '@relay/client/demo';
import { render, screen } from '@testing-library/react-native';
import { App } from '../App';

describe('App', () => {
  it('shows the welcome title', async () => {
    await render(<App client={createDemoMailClient()} />);

    expect(await screen.findByText('Relay')).toBeTruthy();
  });
});
