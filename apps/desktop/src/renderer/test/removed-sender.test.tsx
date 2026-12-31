// @vitest-environment jsdom
import type { AccountScope, MailClient } from '@relay/client';
import { AccountIdSchema, type MailAccount } from '@relay/shared';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { selectFolder } from '../src/features/mail/navigation';
import { NEXT } from '../src/state/folders';
import { setUi, useUiStore } from '../src/state/ui-store';
import { press } from './features-support';
import { openComposer } from './support/composer';
import { later } from './support/later';
import { renderNext, resetNext } from './support/render-next';
import { clientWith, field, openReview, TEXT, typeReply } from './support/review-mail';

const GONE = /^Odosielateľ už nie je pripojený/;
const BLOCKED = 'Účet odosielateľa už nie je pripojený, vyber iný účet';

const click = (element: HTMLElement): void => {
  act(() => {
    fireEvent.click(element);
  });
};

const accountOf = async (mail: MailClient, email: string): Promise<MailAccount | undefined> => {
  const account = (await mail.listAccounts()).find((item) => item.email === email);
  expect(account).toBeDefined();
  return account;
};

const pickSender = (button: HTMLElement, email: string): void => {
  click(button);
  const menu = screen.getByRole('menu', { name: 'Odoslať z účtu' });
  click(within(menu).getByRole('menuitemradio', { name: new RegExp(email) }));
};

const disconnect = async (mail: MailClient, account: MailAccount | undefined): Promise<void> => {
  await act(async () => {
    if (account !== undefined) {
      await mail.removeAccount(account.id);
    }
  });
  await screen.findByRole('button', { name: GONE });
};

const draftOf = async (mail: MailClient, text: string) =>
  (await mail.listDrafts()).find(({ body }) => body === text);

const sentCount = async (mail: MailClient): Promise<number> =>
  (await mail.listThreads({ view: 'sent' })).items.length;

describe('a reply whose chosen account was disconnected', () => {
  beforeEach(resetNext);
  afterEach(resetNext);

  const start = async (): Promise<MailClient> => {
    const mail = clientWith();
    renderNext({ mail });
    await openReview(mail);
    await typeReply();
    pickSender(screen.getByRole('button', { name: /^Odosielateľ: / }), 'meno@studio.sk');
    await disconnect(mail, await accountOf(mail, 'meno@studio.sk'));
    return mail;
  };

  it('is not sent until another account is picked', async () => {
    const mail = await start();
    const sent = await sentCount(mail);
    click(screen.getByRole('button', { name: 'Odoslať' }));

    expect(await screen.findByText(BLOCKED)).toBeDefined();
    expect((await field()).value).toBe(TEXT);
    expect(await sentCount(mail)).toBe(sent);
  });

  it('stays open on leaving instead of being saved under another account', async () => {
    const mail = await start();
    act(() => {
      selectFolder(NEXT);
    });

    expect(await screen.findByText(`Odpoveď sa nepodarilo uložiť: ${BLOCKED}`)).toBeDefined();
    expect((await field()).value).toBe(TEXT);
    expect(await draftOf(mail, TEXT)).toBeUndefined();
  });

  it('is saved under the account picked instead', async () => {
    const mail = await start();
    const picked = await accountOf(mail, 'meno@efabrica.sk');
    pickSender(screen.getByRole('button', { name: GONE }), 'meno@efabrica.sk');
    press('Escape', {}, await field());

    await waitFor(async () => {
      expect((await draftOf(mail, TEXT))?.accountId).toBe(picked?.id);
    });
  });
});

describe('a new message whose account was disconnected', () => {
  beforeEach(resetNext);
  afterEach(() => {
    vi.useRealTimers();
    resetNext();
  });

  const start = async (scope: AccountScope = 'all') => {
    const mail = clientWith();
    renderNext({ mail });
    await screen.findByRole('region', { name: 'Na rade' });
    act(() => {
      setUi({ scope });
    });
    const dialog = openComposer();
    const from = await within(dialog).findByRole('button', { name: /^Od: / });
    const [, email = ''] =
      /, (\S+)\. Zmeniť účet$/.exec(from.getAttribute('aria-label') ?? '') ?? [];
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Komu' }), {
      target: { value: 'prva@firma.sk, ' },
    });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Predmet' }), {
      target: { value: 'Zmluva' },
    });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Text správy' }), {
      target: { value: TEXT },
    });
    await disconnect(mail, await accountOf(mail, email));
    return { mail, dialog };
  };

  it.each([
    ['the main account', 'all' as const],
    ['the account on screen', AccountIdSchema.parse('acc-fl')],
  ])('is not sent from the next account after %s went away', async (_name, scope) => {
    const { mail, dialog } = await start(scope);
    const sent = await sentCount(mail);
    press('Enter', { ctrlKey: true }, within(dialog).getByRole('textbox', { name: 'Text správy' }));

    expect(await screen.findByText(BLOCKED)).toBeDefined();
    expect(useUiStore.getState().overlay?.kind).toBe('compose');
    expect(await sentCount(mail)).toBe(sent);
  });

  const closeButton = () => screen.getByRole('button', { name: 'Zavrieť a uložiť' });
  const close = () => {
    click(closeButton());
  };
  const expectKept = (dialog: HTMLElement): void => {
    expect(useUiStore.getState().overlay?.kind).toBe('compose');
    expect(
      within(dialog).getByRole<HTMLTextAreaElement>('textbox', { name: 'Text správy' }).value,
    ).toBe(TEXT);
  };

  it('is not dropped by a held Escape', async () => {
    const { dialog } = await start();
    press('Escape', {}, dialog);
    expect(await screen.findByText(/ďalšie zatvorenie ho zahodí/)).toBeDefined();
    later(2_000);
    press('Escape', { repeat: true }, dialog);
    press('Escape', { repeat: true }, dialog);
    expectKept(dialog);
  });

  it('is not dropped by a held Enter on the closing button', async () => {
    const { dialog } = await start();
    close();
    expect(press('Enter', { repeat: true }, closeButton())).toBe(false);
    expectKept(dialog);
  });

  it('is not dropped by a double click', async () => {
    const { dialog } = await start();
    close();
    close();
    expectKept(dialog);
  });

  it('warns before closing would drop its text', async () => {
    const { mail } = await start();
    close();
    expect(await screen.findByText(/ďalšie zatvorenie ho zahodí/)).toBeDefined();
    expect(useUiStore.getState().overlay?.kind).toBe('compose');
    expect(await draftOf(mail, TEXT)).toBeUndefined();

    later(2_000);
    close();
    expect(useUiStore.getState().overlay).toBeNull();
  });

  it('is saved under the account picked instead', async () => {
    const { mail } = await start();
    const [next] = await mail.listAccounts();
    pickSender(screen.getByRole('button', { name: GONE }), next?.email ?? '');
    click(screen.getByRole('button', { name: 'Zavrieť a uložiť' }));

    await waitFor(async () => {
      expect((await draftOf(mail, TEXT))?.accountId).toBe(next?.id);
    });
  });
});
