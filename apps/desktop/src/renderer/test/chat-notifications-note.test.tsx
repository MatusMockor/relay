// @vitest-environment jsdom
import { act, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { setUi } from '../src/state/ui-store';
import { resetStores } from './support/render-app';
import { renderSources } from './support/source-app';

const openNotifications = (): void => {
  act(() => {
    setUi({ overlay: { kind: 'settings', section: 'notifications', adding: false } });
  });
};

describe('notification settings', () => {
  afterEach(resetStores);

  it('say that they also apply to Slack while it is on', async () => {
    await renderSources({ features: { chat: true } });
    openNotifications();
    expect(await screen.findByText(/platí aj pre Slack/)).toBeDefined();
  });

  it('do not mention Slack while it is off', async () => {
    await renderSources();
    openNotifications();
    expect(screen.getByRole('dialog', { name: 'Nastavenia' }).textContent).not.toContain('Slack');
  });
});
