// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { demoClient, press, settle } from './features-support';
import { openComposer } from './support/composer';
import { renderApp, resetStores } from './support/render-app';

const EXPAND = 'Zväčšiť na celé okno';
const SHRINK = 'Zmenšiť okno';

const start = async () => {
  const client = demoClient();
  renderApp({ demo: () => client });
  await screen.findByRole('listbox', { name: 'Konverzácie' });
  return { client, dialog: openComposer() };
};

const field = (dialog: HTMLElement, name: string) => within(dialog).getByRole('textbox', { name });

const toggle = (dialog: HTMLElement, name: string) => {
  const button = within(dialog).getByRole('button', { name });
  act(() => {
    if (fireEvent.mouseDown(button)) {
      button.focus();
    }
    fireEvent.click(button);
  });
  return button;
};

const isExpanded = (dialog: HTMLElement) => dialog.classList.contains('full');

describe('expandable composer', () => {
  beforeEach(resetStores);
  afterEach(resetStores);

  it('names the next step on one button next to close', async () => {
    const { dialog } = await start();
    expect(isExpanded(dialog)).toBe(false);
    const button = toggle(dialog, EXPAND);
    expect(isExpanded(dialog)).toBe(true);
    expect(button.getAttribute('aria-label')).toBe(SHRINK);
    expect(button.hasAttribute('aria-pressed')).toBe(false);
    expect(button.nextElementSibling?.getAttribute('aria-label')).toBe('Zavrieť a uložiť');
    toggle(dialog, SHRINK);
    expect(isExpanded(dialog)).toBe(false);
  });

  it('keeps the text, caret, recipients, attachments and draft when toggled', async () => {
    const { client, dialog } = await start();
    act(() => {
      fireEvent.change(field(dialog, 'Komu'), { target: { value: 'eva@firma.sk, ' } });
    });
    const body = field(dialog, 'Text správy') as HTMLTextAreaElement;
    act(() => {
      fireEvent.change(body, { target: { value: 'Prvý riadok\nDruhý riadok' } });
      fireEvent.paste(body, {
        clipboardData: {
          files: [new File([new Uint8Array(10)], 'ponuka.pdf', { type: 'application/pdf' })],
          getData: () => '',
        },
      });
    });
    await waitFor(async () => {
      const draft = (await client.listDrafts()).find((item) => item.body.includes('Druhý'));
      expect(draft?.attachments.map((item) => item.filename)).toEqual(['ponuka.pdf']);
    });
    await settle();
    const drafts = (await client.listDrafts()).length;
    act(() => {
      body.focus();
    });
    body.setSelectionRange(5, 9);

    for (const name of [EXPAND, SHRINK]) {
      toggle(dialog, name);
      expect(field(dialog, 'Text správy')).toBe(body);
      expect(document.activeElement).toBe(body);
      expect([body.selectionStart, body.selectionEnd]).toEqual([5, 9]);
      expect(body.value).toBe('Prvý riadok\nDruhý riadok');
      expect(within(dialog).getByText('ponuka.pdf')).toBeDefined();
      expect(
        within(dialog).getByRole('button', { name: 'Odstrániť príjemcu eva@firma.sk' }),
      ).toBeDefined();
    }
    expect(await client.listDrafts()).toHaveLength(drafts);
  });

  it('does not turn a half typed recipient into a chip when toggled', async () => {
    const { dialog } = await start();
    const to = field(dialog, 'Komu');
    act(() => {
      to.focus();
      fireEvent.change(to, { target: { value: 'eva' } });
    });
    toggle(dialog, EXPAND);
    expect(document.activeElement).toBe(to);
    expect(to).toHaveProperty('value', 'eva');
  });

  it('keeps focus on the button when it is used from the keyboard', async () => {
    const { dialog } = await start();
    const button = within(dialog).getByRole('button', { name: EXPAND });
    act(() => {
      button.focus();
      fireEvent.click(button);
    });
    expect(document.activeElement).toBe(button);
  });

  it('opens the next composer in the size picked in this session', async () => {
    const { dialog } = await start();
    toggle(dialog, EXPAND);
    press('Escape', {}, dialog);
    expect(screen.queryByRole('dialog', { name: 'Nová správa' })).toBeNull();
    expect(isExpanded(openComposer())).toBe(true);
  });

  it('keeps the popovers, the validation and the focus trap working when expanded', async () => {
    const { dialog } = await start();
    toggle(dialog, EXPAND);
    act(() => {
      fireEvent.change(field(dialog, 'Komu'), { target: { value: 'eva@firma.sk, ' } });
      fireEvent.change(field(dialog, 'Text správy'), { target: { value: 'Ahoj' } });
    });
    act(() => {
      fireEvent.click(within(dialog).getByRole('button', { name: /^Od:/ }));
    });
    expect(screen.getByRole('menu', { name: 'Odoslať z účtu' })).toBeDefined();
    press('Escape');
    press('Enter', { ctrlKey: true }, field(dialog, 'Text správy'));
    expect(within(dialog).getByRole('alert').textContent).toContain('Správa nemá predmet.');
    expect(screen.getByRole('dialog', { name: 'Nová správa' })).toBe(dialog);
    expect(isExpanded(dialog)).toBe(true);
    act(() => {
      fireEvent.change(field(dialog, 'Predmet'), { target: { value: 'Porada' } });
    });
    expect(within(dialog).queryByRole('alert')).toBeNull();
    act(() => {
      fireEvent.click(within(dialog).getByRole('button', { name: /Naplánovať odoslanie/ }));
    });
    expect(screen.getByRole('dialog', { name: 'Naplánovať odoslanie' })).toBeDefined();
    press('Escape');
    expect(isExpanded(dialog)).toBe(true);

    const send = within(dialog).getByRole('button', { name: /^Odoslať/ });
    act(() => {
      send.focus();
    });
    press('Tab', {}, send);
    expect(document.activeElement?.getAttribute('aria-label')).toBe(SHRINK);
  });
});
