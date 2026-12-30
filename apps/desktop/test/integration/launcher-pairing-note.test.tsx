// @vitest-environment jsdom
import './support/node-abort-globals';
import { screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resetStores } from '../../src/renderer/test/support/render-app';
import {
  click,
  type LauncherFixture,
  openMailMenu,
  startLauncherFixture,
} from './support/launcher-app';

describe('signing in straight from Odovzdať agentovi', () => {
  let app: LauncherFixture;

  beforeEach(async () => {
    resetStores();
    app = await startLauncherFixture();
  });
  afterEach(async () => {
    resetStores();
    await app.close();
  });

  it('tells where the pairing code comes from', async () => {
    await app.show();
    const menu = await openMailMenu('Obed v piatok?');
    click(within(menu).getByRole('menuitem', { name: 'Odovzdať agentovi…' }));
    const dialog = await screen.findByRole('dialog', { name: 'Odovzdať agentovi' });

    expect(await within(dialog).findByLabelText('Párovací kód')).toBeDefined();
    expect(within(dialog).getByText(/Párovací kód vytvoríš v T3 Code v časti/)).toBeDefined();
    expect(within(dialog).getByText('t3 auth pairing create')).toBeDefined();
  });
});
