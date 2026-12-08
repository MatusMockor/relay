import { NO_PAGING } from '@relay/client/react';
import { act, screen, waitFor } from '@testing-library/react-native';
import {
  auditedClient,
  expectNoProblems,
  MAYBE_SENT_ID,
  seedJournal,
  UNKNOWN_SEND,
} from '../../../test/support/accessibility-screens';
import { MemoryJournalFolder } from '../../../test/support/memory-journal-folder';
import { renderApp, renderWithClient, testServices } from '../../../test/support/render-app';
import { ListFooter } from '../../features/inbox/ListFooter';

describe('accessibility audit of list rows', () => {
  it('names the loading footer of a long list', async () => {
    await renderWithClient(
      auditedClient(),
      <ListFooter paging={{ ...NO_PAGING, hasMore: true, loadingMore: true }} />,
    );
    expectNoProblems(1);
  });

  it('names the unsent, uncertain and unknown rows with their retry', async () => {
    const client = auditedClient();
    const folder = new MemoryJournalFolder();
    await seedJournal(folder);
    const services = testServices(client, { folder });
    services.sends.checks.begin(UNKNOWN_SEND.id, UNKNOWN_SEND.header);
    await renderApp(client, services);
    await waitFor(() => {
      expect(services.sends.checks.snapshot().get(MAYBE_SENT_ID)?.status).toBe('not_found');
    });
    await act(() => {
      services.sends.checks.finish(UNKNOWN_SEND.id, UNKNOWN_SEND.header, 'unknown');
    });

    await screen.findByRole('button', { name: 'Neodoslaný mail, Ponuka pre Janu, Otvoriť' });
    await screen.findByRole('button', { name: 'Stav mailu sa nedá overiť, Zmluva, Skúsiť znova' });
    expectNoProblems(21);
  });
});
