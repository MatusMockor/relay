import { describeWhen, remindPresets } from '@relay/client';
import { demoIds } from '@relay/client/demo';
import type { ThreadDetail } from '@relay/shared';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { actionClient } from './support/action-client';
import { editor, openNewMail, openReply, send, write } from './support/composer';
import { expectNamed, inactiveParts, unnamedControls } from './support/control-names';
import { expectRows, tap } from './support/mail-list';
import { renderMobile } from './support/render-mobile';
import { findThreads, searchField, searchPanel, searchWithFakeClock } from './support/search';
import { rowAction, rowOf } from './support/swipe';
import { panel as tasksPanel, taskRows } from './support/tasks';
import { closeThread, layer, openThread } from './support/thread-screen';
import { UNDO } from './support/toasts';

const NOW = new Date(2026, 10, 30, 10, 15);
const now = () => NOW;
const NEWSLETTER = demoIds.thread('o-newsletter');
const TALK = demoIds.thread('c-mr412');
const LINK = 'https://relay.sk/navod';
const CLOSE = 'Zavrieť';

const appClient = () => {
  const recorded = actionClient({ now });
  const getThread = async (id: ThreadDetail['thread']['id']): Promise<ThreadDetail> => {
    const detail = await recorded.base.getThread(id);
    const textBody = `Návod je na ${LINK}\n\n> Pošli mi návod.`;
    return id === TALK
      ? {
          ...detail,
          messages: detail.messages.map((item) => ({ ...item, textBody, htmlBody: null })),
        }
      : detail;
  };
  return { ...recorded, client: { ...recorded.client, getThread } };
};

const press = (name: string | RegExp): void => {
  fireEvent.click(screen.getByRole('button', { name }));
};

const selectTab = (name: string): HTMLElement => {
  fireEvent.click(screen.getByRole('tab', { name }));
  return screen.getByRole('tabpanel', { name });
};

const expectSheet = (
  opener: string | RegExp,
  title: string,
  names: readonly (string | RegExp)[],
): void => {
  expect(screen.queryByRole('dialog')).toBeNull();
  press(opener);
  expectNamed(screen.getByRole('dialog', { name: title }), [CLOSE, ...names]);
  fireEvent.click(
    within(screen.getByRole('dialog', { name: title })).getByRole('button', { name: CLOSE }),
  );
  expect(screen.queryByRole('dialog')).toBeNull();
};

const showThread = async (id: typeof TALK): Promise<HTMLElement> => {
  openThread(id);
  await within(layer()).findByRole('group', { name: 'Akcie konverzácie' });
  return layer();
};

describe('accessibility', () => {
  it('finds controls without a name', () => {
    const { container } = render(
      <div>
        <button type="button" aria-label=" " />
        <a href="#x">
          <svg />
        </a>
        <input type="search" />
        <textarea />
        <iframe />
        <button type="button" aria-hidden="true">
          Skryté
        </button>
        <button type="button">Hotovo</button>
      </div>,
    );
    expect(unnamedControls(container)).toHaveLength(6);
    expect(unnamedControls(container).join()).not.toContain('Hotovo');
  });

  it.each(['inert', 'hidden'])('finds a surface or a control that is %s', (attribute) => {
    const { container } = render(
      <div>
        <section>
          <button type="button">Hotovo</button>
        </section>
      </div>,
    );
    const section = container.querySelector('section') ?? document.body;
    expect(inactiveParts(container)).toEqual([]);
    expect(inactiveParts(section)).toEqual([]);
    section.toggleAttribute(attribute, true);
    expect(inactiveParts(container)).toHaveLength(1);
    expect(inactiveParts(section)).toHaveLength(2);
    section.toggleAttribute(attribute, false);
    container.toggleAttribute(attribute, true);
    expect(inactiveParts(section)).toHaveLength(2);
  });

  it('names every control', async () => {
    const { base, client } = appClient();
    const { items } = await base.listThreads({ view: 'inbox' });
    const accounts = (await base.listAccounts()).map(({ displayName }) => displayName);
    const presets = remindPresets(NOW).map(
      ({ label, date }) => `${label}, ${describeWhen(date, NOW).phrase}`,
    );
    expect([accounts.length > 1, presets.length > 1]).toEqual([true, true]);
    renderMobile({ client, now });
    await expectRows(items);
    await screen.findByRole('button', { name: 'Napísať mail' });

    expectNamed(screen.getByRole('tablist'), ['Pošta', 'Úlohy', 'Hľadať']);
    expectNamed(screen.getByRole('tabpanel', { name: 'Pošta' }), [
      'Doručená pošta',
      'Účet: Všetky účty',
      'Napísať mail',
      /^Dôležité/,
      rowOf(items[0]).getAttribute('aria-label') ?? '',
      /^Hotovo: /,
      /^Pripomenúť: /,
    ]);
    expectSheet('Doručená pošta', 'Priečinok', ['Pripomenuté', 'Hotovo', 'Archív', 'Odoslané']);
    expectSheet('Účet: Všetky účty', 'Účet', ['Všetky účty', ...accounts]);
    const remind = rowAction('Pripomenúť', rowOf(items[0])).getAttribute('aria-label') ?? '';
    expectSheet(remind, 'Pripomenúť', presets);

    selectTab('Úlohy');
    await waitFor(() => {
      expect(taskRows().length).toBeGreaterThan(0);
    });
    expectNamed(tasksPanel(), ['Účet: Všetky účty', /^Dokončiť úlohy: /, /^(Neprečítané, )?WEB-/]);
    expectSheet('Účet: Všetky účty', 'Účet', ['Všetky účty', ...accounts]);

    selectTab('Hľadať');
    expectNamed(searchPanel(), ['Účet: Všetky účty', 'Hľadať v pošte']);
    expect(searchField().value).toBe('');
    await searchWithFakeClock('web');
    const found = await findThreads(base, 'web');
    await expectRows(found);
    expectNamed(searchPanel(), [
      'Vymazať hľadanie',
      rowOf(found[0]).getAttribute('aria-label') ?? '',
    ]);
    expectSheet('Účet: Všetky účty', 'Účet', ['Všetky účty', ...accounts]);

    const newsletter = await showThread(NEWSLETTER);
    expectNamed(newsletter, ['Zobraziť obrázky', /^Obsah správy: /, 'Hotovo', 'Odpovedať']);
    closeThread();
    const talk = await showThread(TALK);
    expectNamed(talk, [/^Späť na /, /^Správa od /, LINK, 'Zobraziť citovaný text', 'Pripomenúť']);
    expectSheet('Pripomenúť', 'Pripomenúť', presets);

    openReply();
    expectNamed(editor(), [CLOSE, 'Odoslať', /^Od /, /^Odstrániť príjemcu /, 'Komu', 'Text']);
    press(CLOSE);
    closeThread();
    selectTab('Pošta');
    openNewMail();
    write('Komu', 'a@b.sk, zle, ');
    write('Text', 'Ahoj');
    press('Odoslať');
    expectNamed(editor(), [
      CLOSE,
      'Odoslať',
      /^Od /,
      'Odstrániť príjemcu a@b.sk',
      'Odstrániť neplatnú adresu zle',
      'Komu',
      'Predmet',
      'Text',
    ]);
    expectSheet(/^Od /, 'Od', [new RegExp(accounts[0] ?? '-')]);
    press(CLOSE);
    const discard = screen.getByRole('alertdialog', { name: 'Zahodiť rozpísaný mail?' });
    expectNamed(discard, ['Pokračovať v písaní', 'Zahodiť']);
    press('Pokračovať v písaní');
    press('Odstrániť neplatnú adresu zle');
    write('Predmet', 'Víkend');
    send();
    expectNamed(document.querySelector<HTMLElement>('.m-toasts') ?? document.body, [
      'Späť: Odoslanie mailu, Víkend',
    ]);
    tap(UNDO);
    expectNamed(editor(), [CLOSE, 'Odoslať', 'Odstrániť príjemcu a@b.sk']);
  });
});
