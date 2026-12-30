// @vitest-environment jsdom
import './support/node-abort-globals';
import { AccountIdSchema } from '@relay/shared';
import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useUiStore } from '../../src/renderer/src/state/ui-store';
import { openThreadBySubject, press } from '../../src/renderer/test/features-support';
import { resetStores } from '../../src/renderer/test/support/render-app';
import { startDesktop, steps, SUBJECT, swipe } from './support/trackpad-desktop';
import { renderTrayDesktop, startTrayDesktop } from './support/tray-desktop';

const FREELANCE = AccountIdSchema.parse('acc-fl');

const typeReply = async (): Promise<void> => {
  await openThreadBySubject(SUBJECT);
  press('r', {}, document.body);
  const area = await screen.findByRole('textbox', { name: 'Odpoveď' });
  fireEvent.change(area, { target: { value: 'Ahoj, v piatok o 12:00 idem.' } });
};

describe('leaving an open reply from outside the window content', () => {
  beforeEach(resetStores);
  afterEach(resetStores);

  it('saves the reply when the trackpad swipes back', async () => {
    const contents = await startDesktop();
    await typeReply();
    await swipe(contents, steps(4, [-40, 0]));
    expect(useUiStore.getState()).toMatchObject({ openThreadId: null, reply: null });
    expect(await screen.findByText('Koncept uložený')).toBeDefined();
  });

  it('saves the reply when the tray switches the account', async () => {
    const { menuCommands } = await renderTrayDesktop(startTrayDesktop());
    await typeReply();
    act(() => {
      menuCommands.request({ command: 'select-scope', scope: FREELANCE });
    });
    expect(await screen.findByText('Koncept uložený')).toBeDefined();
    expect(useUiStore.getState()).toMatchObject({ scope: FREELANCE, reply: null });
  });
});
