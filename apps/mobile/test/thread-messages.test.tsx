import { messageTimeLabel } from '@relay/client';
import { buildDemoState, createDemoMailClient, demoIds } from '@relay/client/demo';
import type { MailClient } from '@relay/client';
import { type Message, type MessageBodyResult, type ThreadDetail } from '@relay/shared';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hold } from './support/list-clients';
import { tap } from './support/mail-list';
import { layer, messages, olderButtons, renderThread } from './support/thread-screen';

const NOW = new Date(2026, 10, 30, 10, 15);
const now = () => NOW;
const RELEASE = demoIds.thread('z-release');
const ONBOARDING = demoIds.thread('s-onboard');
const OFFLINE = 'Táto správa nie je uložená offline. Zobrazí sa, keď budeš online.';
const GONE = 'Správu sa nepodarilo načítať zo servera.';

const changing =
  (change: (detail: ThreadDetail) => ThreadDetail) =>
  (client: MailClient): MailClient => ({
    ...client,
    getThread: async (id) => change(await client.getThread(id)),
  });

const withMessages = (change: (message: Message, index: number) => Partial<Message>) =>
  changing((detail) => ({
    ...detail,
    messages: detail.messages.map((message, index) => ({ ...message, ...change(message, index) })),
  }));

const remote = (getMessageBody: () => Promise<MessageBodyResult>) => (client: MailClient) => ({
  ...withMessages(() => ({ bodyState: 'remote', textBody: null, htmlBody: null }))(client),
  getMessageBody,
});

const meta = (): string => layer().querySelector('.m-thread-meta')?.textContent ?? '';

describe('thread header', () => {
  it.each([
    [1, '1 mail'],
    [2, '2 maily'],
    [4, '4 maily'],
    [5, '5 mailov'],
  ])('counts %i messages as %s and names the account', async (count, text) => {
    const { detail } = await renderThread(RELEASE, {
      wrap: changing((loaded) => ({
        ...loaded,
        messages: Array.from({ length: count }, (_value, index) =>
          loaded.messages.slice(0, 1).map((message) => ({
            ...message,
            id: demoIds.message(`count-${String(index)}`),
          })),
        ).flat(),
      })),
    });
    expect(detail.messages).toHaveLength(1);
    await waitFor(() => {
      expect(meta()).toContain(`eFabrica, ${text}`);
    });
  });

  it('leaves the account out when there is only one', async () => {
    await renderThread(RELEASE, {
      wrap: (client) => ({
        ...client,
        listAccounts: async () => (await client.listAccounts()).slice(0, 1),
      }),
    });
    await waitFor(() => {
      expect(meta()).toContain('1 mail');
    });
    expect(meta()).not.toContain('eFabrica');
  });

  it('shows the Jira key as in the list', async () => {
    const { detail } = await renderThread(demoIds.thread('c-web482'));
    const key = detail.thread.jiraKey ?? '';
    expect(key).not.toBe('');
    const heading = within(layer()).getByRole('heading');
    expect(heading.querySelector('.m-row-key')?.textContent.trim()).toBe(key);
    expect(heading.textContent.split(key)).toHaveLength(2);
  });
});

describe('messages', () => {
  it('names people, shows the time and compares own addresses without case', async () => {
    const { detail } = await renderThread(ONBOARDING, {
      now,
      wrap: withMessages(({ from }) => ({
        from: from === null ? null : { ...from, email: from.email.toUpperCase() },
      })),
    });
    const [received, sent] = detail.messages;
    expect([received?.from?.name, sent?.from?.email]).toEqual(['Lucia Hrubá', 'meno@efabrica.sk']);
    await waitFor(() => {
      expect(messages()[1]?.textContent).toContain('Ty');
    });
    expect(messages()[0]?.textContent).toContain('Lucia Hrubá');
    expect(messages()[1]?.textContent).toContain('Komu: Lucia Hrubá, Michal Kráľ a 1 ďalší');
    expect(messages().map((message) => message.querySelector('time')?.textContent)).toEqual(
      detail.messages.map(({ date }) => messageTimeLabel(date, NOW)),
    );
    expect(olderButtons()[0]?.getAttribute('aria-label')).toBe(
      `Správa od Lucia Hrubá, Komu: ty, ${messageTimeLabel(received?.date ?? '', NOW)}`,
    );
  });

  it('opens a new last message and keeps the one being read open', async () => {
    const added = { id: demoIds.message('new'), textBody: 'Úplne nová správa' };
    const state = { extra: false };
    const { queryClient, detail } = await renderThread(RELEASE, {
      wrap: changing((loaded) => ({
        ...loaded,
        messages: state.extra
          ? [...loaded.messages, ...loaded.messages.map((message) => ({ ...message, ...added }))]
          : loaded.messages,
      })),
    });
    expect(detail.messages).toHaveLength(1);
    const body = messages()[0]?.querySelector('.m-text');
    expect(body).not.toBeNull();
    state.extra = true;
    await act(() => queryClient.invalidateQueries({ queryKey: ['mail', 'threads', 'detail'] }));
    expect(await screen.findByText('Úplne nová správa')).toBeDefined();
    expect(messages()[0]?.querySelector('.m-text')).toBe(body);
    expect(olderButtons().map((button) => button.getAttribute('aria-expanded'))).toEqual(['true']);
  });

  it.each([
    ['', '', 'Ukážka', 'Ukážka'],
    [' \n', null, 'Ukážka', 'Ukážka'],
    [null, '<p>&nbsp;</p><style>p{color:red}</style>', 'Ukážka', 'Ukážka'],
    ['Text', '<div> </div>', 'Ukážka', 'Text'],
    [null, null, '', 'Táto správa nemá žiadny text.'],
    ['', '<br>', ' ', 'Táto správa nemá žiadny text.'],
  ])('never shows an empty message: %j, %j, %j', async (textBody, htmlBody, snippet, shown) => {
    await renderThread(RELEASE, {
      wrap: withMessages(() => ({ textBody, htmlBody, snippet })),
    });
    expect(layer().querySelector('iframe')).toBeNull();
    expect(within(layer()).getByText(shown)).toBeDefined();
  });
});

describe('a message that cannot be cleaned', () => {
  const htmlBody = '<p>Nečistený obsah</p>';
  const FAILED = 'Formátovanú správu sa nepodarilo bezpečne zobraziť.';

  beforeEach(() => {
    vi.spyOn(DOMParser.prototype, 'parseFromString').mockReturnValue(undefined as never);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    ['Celý text', 'Ukážka', 'Celý text'],
    [null, 'Ukážka', 'Ukážka'],
  ])('shows safe text from %j or %j', async (textBody, snippet, shown) => {
    await renderThread(RELEASE, { wrap: withMessages(() => ({ textBody, htmlBody, snippet })) });
    expect(within(layer()).getByText(shown)).toBeDefined();
    expect(within(layer()).getByText(FAILED)).toBeDefined();
    expect(layer().querySelector('iframe')).toBeNull();
    expect(layer().textContent).not.toContain('Nečistený obsah');
  });

  it('explains itself when there is no text at all', async () => {
    await renderThread(RELEASE, {
      wrap: withMessages(() => ({ textBody: null, htmlBody, snippet: '' })),
    });
    expect(within(layer()).getByText(FAILED)).toBeDefined();
    expect(layer().querySelector('iframe')).toBeNull();
  });
});

describe('messages without a stored body', () => {
  const snippetOf = (detail: ThreadDetail): string => detail.messages.at(-1)?.snippet ?? '';

  it('loads through the demo client and shows the snippet until then', async () => {
    const gate = hold();
    const { base, detail } = await renderThread(RELEASE, {
      wrap: (client) => {
        const message = demoIds.message('z-release-m0');
        const bodies = new Map([[message, { textBody: 'Celá správa', htmlBody: null }]]);
        const state = createRemoteDemo(message, bodies);
        return {
          ...client,
          getThread: state.getThread,
          getMessageBody: async (id) => {
            await gate.released;
            return state.getMessageBody(id);
          },
        };
      },
    });
    expect((await base.getThread(RELEASE)).messages[0]?.bodyState).toBeUndefined();
    expect(snippetOf(detail)).not.toBe('');
    expect(layer().textContent).toContain(snippetOf(detail));
    expect(screen.getByText('Načítavam správu…')).toBeDefined();
    gate.release();
    expect(await screen.findByText('Celá správa')).toBeDefined();
    expect(layer().textContent).not.toContain(snippetOf(detail));
  });

  it.each([
    ['offline', OFFLINE],
    ['gone', GONE],
  ] as const)('explains the result %s under the snippet', async (status, notice) => {
    const { detail } = await renderThread(RELEASE, {
      wrap: remote(() => Promise.resolve({ status })),
    });
    expect(await screen.findByText(notice)).toBeDefined();
    expect(layer().textContent).toContain(snippetOf(detail));
    expect(screen.queryByRole('button', { name: 'Skúsiť znova' })).toBeNull();
  });

  it('can be retried after an error', async () => {
    const state = { fails: true };
    const { detail } = await renderThread(RELEASE, {
      wrap: remote(() =>
        state.fails
          ? Promise.reject(new Error('Spojenie zlyhalo'))
          : Promise.resolve({ status: 'ok', textBody: null, htmlBody: '<p>Celá správa</p>' }),
      ),
    });
    expect(await screen.findByText('Spojenie zlyhalo')).toBeDefined();
    expect(layer().textContent).toContain(snippetOf(detail));
    state.fails = false;
    tap('Skúsiť znova');
    await waitFor(() => {
      expect(layer().querySelector('iframe')?.srcdoc).toContain('Celá správa');
    });
    expect(screen.queryByText('Spojenie zlyhalo')).toBeNull();
  });

  it('loads an older message only after it is opened', async () => {
    const asked: number[] = [];
    await renderThread(ONBOARDING, {
      wrap: remote(() => {
        asked.push(asked.length);
        return Promise.resolve({ status: 'ok', textBody: 'Telo', htmlBody: null });
      }),
    });
    expect(await screen.findByText('Telo')).toBeDefined();
    expect(asked).toHaveLength(1);
    fireEvent.click(olderButtons()[0] ?? document.body);
    await waitFor(() => {
      expect(screen.getAllByText('Telo')).toHaveLength(2);
    });
    expect(asked).toHaveLength(2);
  });
});

const createRemoteDemo = (
  id: Message['id'],
  bodies: ReadonlyMap<Message['id'], { textBody: string | null; htmlBody: string | null }>,
): Pick<MailClient, 'getThread' | 'getMessageBody'> => {
  const state = buildDemoState(NOW);
  const record = state.threads.get('z-release');
  expect(record?.messages[0]?.id).toBe(id);
  record?.messages.splice(0, 1, {
    ...(record.messages[0] as Message),
    bodyState: 'remote',
    textBody: null,
  });
  return createDemoMailClient({
    state,
    remoteBodies: { delayMs: 0, offline: () => false, bodies },
  });
};
