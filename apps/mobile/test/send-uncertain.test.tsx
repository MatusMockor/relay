import { MailClientError } from '@relay/client';
import { act, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useMobileUi } from '../src/state/mobile-ui-store';
import {
  advance,
  fillNewMail,
  queryEditor,
  renderCompose,
  send,
  toastText,
  UNDO_MS,
  values,
} from './support/composer';
import { tap } from './support/mail-list';
import { OPEN, UNDO } from './support/toasts';

const MAYBE_SENT = 'Mail možno neodišiel';
const WARNING = 'Tento mail mohol už odísť. Ak ho odošleš znova, príjemca ho môže dostať dvakrát.';
const LOST = new MailClientError({
  code: 'internal',
  message: 'Spojenie s jadrom aplikácie sa prerušilo.',
  delivery: 'uncertain',
});

type Ending = 'uncertain' | 'refused' | 'sent';

const rows = () =>
  screen
    .queryAllByRole('button', { name: /^(Neodoslaný mail|Mail možno neodišiel), / })
    .map((row) => row.getAttribute('aria-label'));

const warning = (): string | null => screen.queryByRole('status')?.textContent ?? null;

const openRow = async (): Promise<void> => {
  act(() => {
    screen.getByRole('button', { name: /, Otvoriť$/ }).click();
  });
  await advance(0);
};

const renderUncertain = async () => {
  const ending: { next: Ending } = { next: 'uncertain' };
  const answers: Record<Ending, () => Promise<void>> = {
    uncertain: () => Promise.reject(LOST),
    refused: () => Promise.reject(new Error('Schránka je plná')),
    sent: () => Promise.resolve(),
  };
  const rendered = await renderCompose({ onSend: () => answers[ending.next]() });
  fillNewMail('Prvý');
  vi.useFakeTimers();
  send();
  await advance(UNDO_MS);
  return { ...rendered, ending };
};

describe('a send whose delivery is uncertain', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('is not shown as failed and warns before it goes out again', async () => {
    const { drafts, ending } = await renderUncertain();

    expect(toastText()).toBe(MAYBE_SENT);
    expect(screen.getByRole('button', { name: OPEN }).getAttribute('aria-label')).toBe(
      `Otvoriť: ${MAYBE_SENT}, Prvý`,
    );
    expect(rows()).toEqual([`${MAYBE_SENT}, Prvý, Otvoriť`]);
    await openRow();
    expect(values().subject).toBe('Prvý');
    expect(warning()).toBe(WARNING);
    ending.next = 'sent';
    send();
    await advance(UNDO_MS);
    expect(drafts().map(({ subject }) => subject)).toEqual(['Prvý', 'Prvý']);
    expect(rows()).toEqual([]);
    expect(useMobileUi.getState().composerMaybeSent).toBe(false);
  });

  it('keeps the warning when the next attempt is refused or undone', async () => {
    const { ending } = await renderUncertain();
    await openRow();
    ending.next = 'refused';
    send();
    await advance(UNDO_MS);

    expect(toastText()).toBe('Odoslanie zlyhalo: Schránka je plná');
    expect(rows()).toEqual([`${MAYBE_SENT}, Prvý, Otvoriť`]);
    await openRow();
    expect(warning()).toBe(WARNING);
    send();
    tap(UNDO);
    expect(values().subject).toBe('Prvý');
    expect(warning()).toBe(WARNING);
  });

  it('shows no warning for a mail that was only refused', async () => {
    const rendered = await renderCompose({
      onSend: () => Promise.reject(new Error('Schránka je plná')),
    });
    expect(rendered.sent).toEqual([]);
    fillNewMail('Druhý');
    expect(warning()).toBeNull();
    vi.useFakeTimers();
    send();
    await advance(UNDO_MS);

    expect(rows()).toEqual(['Neodoslaný mail, Druhý, Otvoriť']);
    await openRow();
    expect(queryEditor()).not.toBeNull();
    expect(warning()).toBeNull();
  });
});
