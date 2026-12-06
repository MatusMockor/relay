import { createDemoMailClient } from '@relay/client/demo';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { MemoryJournalFolder } from '../../../../test/support/memory-journal-folder';
import { tempJournalFolder } from '../../../../test/support/node-journal-folder';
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

  it('says so when an unreadable send cannot be discarded', async () => {
    const client = createDemoMailClient();
    const temp = tempJournalFolder();
    const { folder } = temp;
    await folder.writeText('send-broken.1.json', '{"id":"send-broken"}');
    folder.refuseRead = (name) => name.startsWith('send-broken');
    folder.refuseDelete = true;
    await renderApp(client, testServices(client, { folder }));
    const discard = await screen.findByRole('button', { name: `${UNREADABLE} Zahodiť` });

    await fireEvent.press(discard);

    expect(await screen.findByText('Mail sa nepodarilo zahodiť. Skús to znova.')).toBeTruthy();
    folder.refuseDelete = false;
    await fireEvent.press(discard);
    await waitFor(() => {
      expect(screen.queryByText(UNREADABLE)).toBeNull();
    });
    expect(await folder.names()).toEqual([]);
    temp.cleanup();
  });
});
