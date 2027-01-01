// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AgentsView } from '../src/features/agents/AgentsView';
import { agentsFolder } from '../src/state/folders';
import { useUiStore } from '../src/state/ui-store';
import { newWorkFixture, resetNewWork, tap } from './support/new-work';
import { renderAgents } from './support/render-agents';
import { openHubPalette, pressEnter, renderSearchHub } from './support/search-hub';

beforeEach(resetNewWork);
afterEach(resetNewWork);

describe('places that open new work', () => {
  it('opens from the bar of the overview with its source', async () => {
    const { agents } = newWorkFixture();
    renderAgents(<AgentsView source="hermes" />, { bridge: agents.bridge });
    tap(await screen.findByRole('button', { name: 'Nová práca' }));

    expect(useUiStore.getState().overlay).toEqual({ kind: 'newWork', source: 'hermes' });
  });

  it('opens from the command palette with the source of the open overview', async () => {
    renderSearchHub({ folder: agentsFolder('paperclip') });
    const dialog = await openHubPalette('nova praca');
    await waitFor(() => {
      expect(within(dialog).getAllByRole('option')[0]?.textContent).toContain('Nová práca');
    });
    pressEnter(dialog);

    expect(useUiStore.getState().overlay).toEqual({ kind: 'newWork', source: 'paperclip' });
  });

  it('is not offered when every agent source is hidden', async () => {
    renderSearchHub({ hiddenSources: ['t3', 'hermes', 'paperclip'] });
    const dialog = await openHubPalette();
    fireEvent.change(within(dialog).getByRole('combobox'), { target: { value: 'nova praca' } });

    expect(within(dialog).queryByText('Nová práca')).toBeNull();
  });
});
