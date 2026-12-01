import type { ThreadId } from '@relay/shared';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { expect, vi } from 'vitest';
import { useToastStore } from '../../src/state/toast-store';
import { actionClient, type ActionClientOptions } from './action-client';
import { tap } from './mail-list';
import { renderMobile } from './render-mobile';
import { sendRecorder } from './send-recorder';
import { renderThread, type ThreadOptions } from './thread-screen';

const EDITOR = { name: /^(Nový mail|Odpoveď)$/ };

export const UNDO_MS = 5_000;
export const SENT_TOAST = 'Ukážka: mail sa nikam neodoslal';
export const UNSENT = { name: /^Neodoslaný mail/ };
export const TWO_RECIPIENTS = 'a@b.sk, Jana <jana@b.sk>';

export interface SendOptions {
  readonly onSend?: () => Promise<void>;
  readonly undoSendMs?: number;
}

export const editor = (): HTMLElement => screen.getByRole('region', EDITOR);

export const queryEditor = (): HTMLElement | null => screen.queryByRole('region', EDITOR);

export const field = (label: string): HTMLInputElement =>
  within(editor()).getByLabelText<HTMLInputElement>(label);

export const write = (label: string, value: string): void => {
  fireEvent.change(field(label), { target: { value } });
};

export const chips = (): string[] =>
  [...editor().querySelectorAll('.m-chip')].map((chip) => chip.textContent);

export const senderText = (): string | null =>
  editor().querySelector('.m-sender')?.textContent ?? null;

export const values = () => ({
  title: editor().querySelector('h1')?.textContent,
  sender: senderText(),
  chips: chips(),
  recipientText: field('Komu').value,
  subject: field('Predmet').value,
  body: field('Text').value,
});

export const errorOf = (label: string): string | null => {
  const control = field(label);
  const note = document.getElementById(control.getAttribute('aria-describedby') ?? '');
  expect(control.getAttribute('aria-invalid')).toBe(note === null ? null : 'true');
  expect(note?.getAttribute('role') ?? 'alert').toBe('alert');
  return note?.textContent ?? null;
};

export const toastText = (): string | null => useToastStore.getState().toast?.message ?? null;

export const advance = (ms: number): Promise<void> =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

export const renderCompose = async ({
  onSend,
  undoSendMs = UNDO_MS,
  ...options
}: SendOptions & ActionClientOptions = {}) => {
  const recorder = sendRecorder(onSend);
  const recorded = actionClient(options);
  const mobile = renderMobile({ client: recorder.wrap(recorded.client), undoSendMs });
  const accounts = await recorded.base.listAccounts();
  expect(accounts.length).toBeGreaterThan(1);
  await screen.findByRole('button', { name: 'Napísať mail' });
  return { ...recorded, ...mobile, ...recorder, accounts };
};

const activate = (name: string): void => {
  const control = screen.getByRole('button', { name });
  fireEvent.pointerDown(control);
  fireEvent.click(control);
};

export const openNewMail = (): void => {
  activate('Napísať mail');
  expect(values().title).toBe('Nový mail');
};

export const fillNewMail = (subject = 'Víkend', body = 'Ahoj, prídeš?'): void => {
  openNewMail();
  write('Komu', TWO_RECIPIENTS);
  write('Predmet', subject);
  write('Text', body);
};

export const renderReply = async (
  threadId: ThreadId,
  { onSend, undoSendMs = UNDO_MS, ...options }: SendOptions & ThreadOptions = {},
) => {
  const recorder = sendRecorder(onSend);
  const rendered = await renderThread(threadId, {
    ...options,
    wrap: (client) => recorder.wrap(options.wrap?.(client) ?? client),
    dependencies: { undoSendMs },
  });
  await screen.findByRole('button', { name: 'Odpovedať' });
  return { ...rendered, ...recorder };
};

export const openReply = (): void => {
  activate('Odpovedať');
  expect(values().title).toBe('Odpoveď');
};

export const send = (): void => {
  tap('Odoslať');
  expect(queryEditor()).toBeNull();
};

export const expectFocus = async (control: () => HTMLElement): Promise<void> => {
  await waitFor(() => {
    expect(document.activeElement).toBe(control());
  });
};
