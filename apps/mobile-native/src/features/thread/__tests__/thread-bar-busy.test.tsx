import { createDemoMailClient } from '@relay/client/demo';
import { fireEvent, screen } from '@testing-library/react-native';
import { NEWSLETTER_SUBJECT, threadIdOf } from '../../../../test/support/demo-threads';
import { barButton, renderThreadStack } from '../../../../test/support/thread-actions-driver';

describe('thread action bar busy latch', () => {
  it('enables the bar again when a pressed action is refused', async () => {
    const base = createDemoMailClient();
    const threadId = await threadIdOf(base, NEWSLETTER_SUBJECT);
    expect(threadId).not.toBeNull();
    if (threadId === null) {
      return;
    }
    const client = { ...base, listAccounts: () => Promise.resolve([]) };
    await renderThreadStack(client, threadId);
    await screen.findByRole('header', { name: NEWSLETTER_SUBJECT });
    const reply = await screen.findByRole('button', { name: 'Odpovedať' });

    await fireEvent.press(reply);

    expect(screen.getByRole('header', { name: NEWSLETTER_SUBJECT })).toBeTruthy();
    expect(barButton('Hotovo')).not.toBeDisabled();
    expect(barButton('Odpovedať')).not.toBeDisabled();
  });
});
