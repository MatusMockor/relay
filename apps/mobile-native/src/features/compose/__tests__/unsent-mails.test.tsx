import { createDemoMailClient } from '@relay/client/demo';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { MemoryJournalFolder } from '../../../../test/support/memory-journal-folder';
import { releaseRenderedApps, renderApp, testServices } from '../../../../test/support/render-app';

const UNREADABLE = 'Neodoslaný mail sa nepodarilo načítať.';

describe('unsent mails on the inbox', () => {
  it('lists an unreadable send on every launch until it is discarded', async () => {
    const client = createDemoMailClient();
    const folder = new MemoryJournalFolder();
    const logs: string[] = [];
    await folder.writeText('send-broken.1.json', '{"id":"send-broken","state":');
    await renderApp(client, testServices(client, { folder, log: (line) => logs.push(line) }));

    expect(await screen.findByText(UNREADABLE)).toBeTruthy();
    expect(logs.filter((line) => line.includes('send-broken'))).toHaveLength(1);
    await releaseRenderedApps();
    await renderApp(client, testServices(client, { folder }));
    await fireEvent.press(await screen.findByRole('button', { name: `${UNREADABLE} Zahodiť` }));

    await waitFor(() => {
      expect(screen.queryByText(UNREADABLE)).toBeNull();
    });
    expect(await folder.names()).toEqual([]);
  });
});
