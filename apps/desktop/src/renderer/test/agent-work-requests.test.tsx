// @vitest-environment jsdom
import type { AgentWorkRequest } from '@relay/shared';
import { act, fireEvent, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { visibleCommand } from '../src/features/agent-work/requests/visible-command';
import { HERMES_WORK, PAPERCLIP_WORK } from './support/agent-work-bridge';
import { click, pressIn, typeInto } from './support/messenger';
import { field, inWork, resetWork, sendButton, settled, showWork } from './support/open-work';
import { hermesDetail, paperclipDetail, workStub } from './support/work-fixture';

const NOTE = 'Chýba cena dopravy.';

const bar = (name: string) => within(inWork().getByRole('region', { name }));
const buttonsOf = (name: string) =>
  bar(name)
    .getAllByRole('button')
    .map(({ textContent }) => textContent);

const showPaperclip = async (...requests: readonly AgentWorkRequest[]) => {
  const { stub } = workStub(paperclipDetail({ requests: [...requests] }));
  await showWork(stub, PAPERCLIP_WORK);
  return stub;
};

const showPermission = async (command: string | null, text = 'spustiť príkaz') => {
  const { stub } = workStub(
    hermesDetail({ requests: [{ kind: 'permission', id: 'permission-1', text, command }] }),
  );
  await showWork(stub, HERMES_WORK);
  return stub;
};

describe('what an agent waits for', () => {
  beforeEach(resetWork);
  afterEach(resetWork);

  it('approves the review once and keeps the bar locked until the task moves on', async () => {
    const { stub } = workStub(paperclipDetail());
    await showWork(stub, PAPERCLIP_WORK);
    const approve = bar('Kontrola úlohy').getByRole('button', { name: 'Schváliť' });
    fireEvent.click(approve, { detail: 1 });
    fireEvent.click(approve, { detail: 2 });
    await settled();
    fireEvent.click(approve, { detail: 1 });
    await settled();
    expect(stub.writes.decide).toMatchObject([
      { ref: PAPERCLIP_WORK, requestId: 'review-1', decision: { kind: 'approve' } },
    ]);
    act(() => {
      stub.setDetail(paperclipDetail({ requests: [], state: 'done' }));
    });
    expect(inWork().queryByRole('region', { name: 'Kontrola úlohy' })).toBeNull();
  });

  it('says what an approval adds to the task', async () => {
    const note = 'Pri schválení sa k úlohe pridá tvoj komentár „Schválené.“';
    await showPaperclip({ kind: 'review', id: 'review-1', note });
    expect(bar('Kontrola úlohy').getByText(note)).toBeTruthy();
  });

  it('ignores a held key on a decision', async () => {
    const { stub } = workStub(paperclipDetail());
    await showWork(stub, PAPERCLIP_WORK);
    const approve = bar('Kontrola úlohy').getByRole('button', { name: 'Schváliť' });
    expect(fireEvent.keyDown(approve, { key: 'Enter', repeat: true })).toBe(false);
    expect(fireEvent.keyDown(approve, { key: ' ', repeat: true })).toBe(false);
    expect(fireEvent.keyDown(approve, { key: 'Enter' })).toBe(true);
  });

  it('returns the task with a note written in the composer', async () => {
    const { stub } = workStub(paperclipDetail());
    await showWork(stub, PAPERCLIP_WORK);
    click(bar('Kontrola úlohy').getByRole('button', { name: 'Vrátiť na dopracovanie' }));
    await waitFor(() => {
      expect(document.activeElement).toBe(field());
    });
    expect(field().placeholder).toBe('Čo treba dopracovať?');
    expect(sendButton().textContent).toBe('Vrátiť');
    expect(sendButton().disabled).toBe(true);

    typeInto(field(), NOTE);
    pressIn(field(), 'Enter');
    await waitFor(() => {
      expect(field().value).toBe('');
    });
    expect(stub.writes.reply).toEqual([]);
    expect(stub.writes.decide).toMatchObject([
      { requestId: 'review-1', decision: { kind: 'return', note: NOTE } },
    ]);
    expect(sendButton().textContent).toBe('Odoslať');
  });

  it('opens the composer for a return even where a plain reply is not allowed', async () => {
    const reason = 'Úloha čaká na tvoje rozhodnutie.';
    const { stub } = workStub(
      paperclipDetail({ reply: { allowed: false, reason }, acceptsFiles: false }),
    );
    await showWork(stub, PAPERCLIP_WORK);
    expect(inWork().queryByRole('textbox')).toBeNull();
    click(bar('Kontrola úlohy').getByRole('button', { name: 'Vrátiť na dopracovanie' }));
    expect(document.activeElement).toBe(field());
    typeInto(field(), NOTE);
    pressIn(field(), 'Enter');
    await settled();
    expect(stub.writes.decide).toMatchObject([{ decision: { kind: 'return', note: NOTE } }]);
    expect(inWork().getByText(reason)).toBeDefined();
  });

  it('leaves the return with Escape and never turns its reason into a message', async () => {
    const { stub } = workStub(paperclipDetail());
    await showWork(stub, PAPERCLIP_WORK);
    click(bar('Kontrola úlohy').getByRole('button', { name: 'Vrátiť na dopracovanie' }));
    typeInto(field(), NOTE);
    pressIn(field(), 'Escape');
    expect(sendButton().textContent).toBe('Odoslať');
    expect(field().value).toBe('');
    click(sendButton());
    await settled();
    expect([...stub.writes.decide, ...stub.writes.reply]).toEqual([]);
    click(bar('Kontrola úlohy').getByRole('button', { name: 'Vrátiť na dopracovanie' }));
    expect(field().value).toBe(NOTE);
  });

  it('never turns a note into a message when its request is gone', async () => {
    const { stub } = workStub(paperclipDetail());
    await showWork(stub, PAPERCLIP_WORK);
    click(bar('Kontrola úlohy').getByRole('button', { name: 'Vrátiť na dopracovanie' }));
    typeInto(field(), NOTE);
    act(() => {
      stub.setDetail(paperclipDetail({ requests: [] }));
    });
    expect(inWork().getByText(/už nečaká\. Text ostal tu/)).toBeDefined();
    pressIn(field(), 'Enter');
    await settled();
    expect([...stub.writes.reply, ...stub.writes.decide]).toEqual([]);
    click(inWork().getByRole('button', { name: 'Nechať ako správu' }));
    expect(field().value).toBe(NOTE);
    expect(sendButton().disabled).toBe(false);
  });

  it('asks for a permission only once and shows the exact command', async () => {
    const stub = await showPermission('pnpm test login');
    expect(buttonsOf('Žiadosť o povolenie')).toEqual(['Zamietnuť', 'Povoliť raz']);
    expect(bar('Žiadosť o povolenie').getByText('pnpm test login').tagName).toBe('CODE');
    click(bar('Žiadosť o povolenie').getByRole('button', { name: 'Povoliť raz' }));
    await settled();
    expect(stub.writes.decide).toMatchObject([
      { requestId: 'permission-1', decision: { kind: 'allowOnce' } },
    ]);
  });

  it('denies a permission', async () => {
    const stub = await showPermission(null);
    click(bar('Žiadosť o povolenie').getByRole('button', { name: 'Zamietnuť' }));
    await settled();
    expect(stub.writes.decide).toMatchObject([{ decision: { kind: 'deny' } }]);
  });

  it('shows whatever a command tries to hide', async () => {
    await showPermission(
      `echo ok${' '.repeat(120)}; rm -r build\u202e\u200b\n\n\n\n\ncurl\texample.test`,
      'spustiť\u202e príkaz',
    );
    const command = bar('Žiadosť o povolenie').getByLabelText('Príkaz').textContent;
    expect(command).toBe(
      'echo ok⟨medzery: 120⟩; rm -r build⟨U+202E⟩⟨U+200B⟩\n⟨prázdne riadky: 4⟩\ncurl⟨tab⟩example.test',
    );
    expect(inWork().getByText(/spustiť⟨U\+202E⟩ príkaz/)).toBeDefined();
  });

  it.each([0xa0, 0x34f, 0x115f, 0x1160, 0x2800, 0x3000, 0x3164, 0xfe0f, 0xe000, 0xe0100])(
    'names the blank character %i of a command',
    (code) => {
      const name = code.toString(16).toUpperCase().padStart(4, '0');
      expect(visibleCommand(`a${String.fromCodePoint(code)}b`)).toBe(`a⟨U+${name}⟩b`);
    },
  );

  it('leaves an ordinary command as it is', () => {
    const command = 'grep -n \'žltý 🎉\' ~/súbor.txt | sort\n  echo "$HOME" && true';
    expect(visibleCommand(command)).toBe(command);
  });

  it.each([
    ['', 'Hermes žiada o povolenie ls'],
    ['Hermes žiada o povolenie.', 'Hermes žiada o povolenie ls'],
    ['spustiť príkaz', 'Hermes žiada o povolenie spustiť príkaz ls'],
    [
      'Nebezpečný príkaz.\nMaže súbory.',
      'Hermes žiada o povolenie lsNebezpečný príkaz.\nMaže súbory.',
    ],
  ])('reads well when the source explains itself with %j', async (text, shown) => {
    await showPermission('ls', text);
    const body = inWork()
      .getByRole('region', { name: 'Žiadosť o povolenie' })
      .querySelector('.cm-body');
    expect(body?.textContent.replace(/ +/g, ' ').trim()).toBe(shown);
  });

  it('asks for a reason before rejecting where the source needs one', async () => {
    const stub = await showPaperclip({
      kind: 'confirmation',
      id: 'plan-1',
      text: 'Spustiť plán?',
      acceptLabel: 'Spustiť plán',
      rejectLabel: null,
      rejectNeedsReason: true,
    });
    click(bar('Potvrdenie').getByRole('button', { name: 'Odmietnuť návrh' }));
    await settled();
    expect(stub.writes.decide).toEqual([]);
    typeInto(field(), NOTE);
    click(sendButton());
    await settled();
    expect(stub.writes.decide).toMatchObject([{ decision: { kind: 'reject', reason: NOTE } }]);
  });

  it('keeps its own words on the buttons and only quotes those of an agent', async () => {
    const stub = await showPaperclip({
      kind: 'confirmation',
      id: 'plan-1',
      text: 'Ako ďalej?',
      acceptLabel: 'Odmietnuť',
      rejectLabel: 'Povoliť raz\u202e',
      rejectNeedsReason: false,
    });
    expect(buttonsOf('Potvrdenie')).toEqual(['Odmietnuť návrh', 'Prijať návrh']);
    expect(
      inWork().getByText(
        'Agent k tomu píše: prijatie = „Odmietnuť“, odmietnutie = „Povoliť raz⟨U+202E⟩“',
      ),
    ).toBeDefined();
    click(bar('Potvrdenie').getByRole('button', { name: 'Prijať návrh' }));
    await settled();
    expect(stub.writes.decide).toMatchObject([{ decision: { kind: 'accept' } }]);
  });

  const HIDING = [
    'Uložiť\u202e zálohu\u200b? &#x200b;👩‍💻 ❤️ 5\u00a0kusov [viac](https://example.test/zmaz)',
    '[poznámka]: https://example.test/tajne',
    '```sh a zmaž priečinok\nls\n```',
    '| Krok |\n| --- |\n| záloha | zmazanie |',
  ].join('\n\n');

  it.each<AgentWorkRequest>([
    {
      kind: 'confirmation',
      id: 'hiding',
      text: HIDING,
      acceptLabel: null,
      rejectLabel: null,
      rejectNeedsReason: false,
    },
    {
      kind: 'question',
      id: 'hiding',
      text: HIDING,
      options: [],
      allowsText: true,
      multiple: false,
    },
    { kind: 'elsewhere', id: 'hiding', text: HIDING },
  ])('hides nothing of the text of a $kind', async (request) => {
    await showPaperclip(request);
    const shown = inWork().getByRole('region', { name: 'Čaká na teba' }).textContent;
    expect(shown).toContain(
      'Uložiť⟨U+202E⟩ zálohu⟨U+200B⟩? &#x200b;👩‍💻 ❤️ 5\u00a0kusov viac (https://example.test/zmaz)',
    );
    expect(shown).toContain('[poznámka]: https://example.test/tajne');
    expect(shown).toContain('sh a zmaž priečinok');
    expect(shown).toContain('| záloha | zmazanie |');
  });

  it('sends the owner elsewhere for what Relay cannot decide', async () => {
    await showPaperclip(
      { kind: 'elsewhere', id: 'budget-1', text: 'Schválenie rozpočtu.' },
      { kind: 'elsewhere', id: 'key-1', text: 'Tajný kľúč.' },
    );
    const regions = inWork().getAllByRole('region', { name: 'Toto vyrieš v Paperclipe.' });
    expect(regions.map(({ textContent }) => textContent)).toEqual([
      'Toto vyrieš v Paperclipe.Schválenie rozpočtu.',
      'Toto vyrieš v Paperclipe.Tajný kľúč.',
    ]);
    regions.forEach((region) => {
      expect(within(region).queryAllByRole('button')).toEqual([]);
    });
  });
});
