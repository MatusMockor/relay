// @vitest-environment jsdom
import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { agentRunFolder } from '../src/state/folders';
import { useToastStore } from '../src/state/toast-store';
import { useUiStore } from '../src/state/ui-store';
import { agentRun, agentSnapshot } from './support/agent-bridge';
import { PAPERCLIP_WORK } from './support/agent-work-bridge';
import { gate } from './support/gate';
import {
  actionIn,
  newWorkFixture,
  type NewWorkFixture,
  openDialog,
  press,
  resetNewWork,
  restartRelay,
  tap,
  tapWhenFound,
  tapWhenReady,
  TARGETS,
  textOf,
  tile,
  waitForTargets,
  write,
} from './support/new-work';

const TEXT = 'Skontroluj preklady na webe.';
const UNCERTAIN = { status: 'uncertain', message: 'Spojenie sa prerušilo.' } as const;

let app: NewWorkFixture;

const sendPaperclip = async (): Promise<HTMLElement> => {
  const dialog = await openDialog('paperclip');
  await waitForTargets(dialog, 'Firma');
  write(dialog, TEXT);
  tap(actionIn(dialog, 'Zadať úlohu'));
  return dialog;
};

beforeEach(() => {
  resetNewWork();
  app = newWorkFixture();
});

afterEach(resetNewWork);

describe('new work without a clear answer', () => {
  it('asks to check first and resends only by a second act with the same key', async () => {
    app.work.started = UNCERTAIN;
    app.show();
    const dialog = await sendPaperclip();
    await within(dialog).findByText(/Spojenie sa prerušilo/);

    expect(textOf(dialog).value).toBe(TEXT);
    expect(textOf(dialog).readOnly).toBe(true);
    expect(tile(dialog, 'Hermes').disabled).toBe(true);
    expect(within(dialog).queryByRole('button', { name: 'Poslať znova' })).toBeNull();
    press(textOf(dialog), { key: 'Enter', metaKey: true });
    expect(app.work.writes.start).toHaveLength(1);

    tap(actionIn(dialog, 'Skontrolovať'));
    await within(dialog).findByText(/zatiaľ nie je žiadna nová úloha/);
    expect(app.agents.refreshes).toBe(1);
    expect(app.work.writes.start).toHaveLength(1);
    app.work.started = { status: 'done', value: PAPERCLIP_WORK };
    tap(actionIn(dialog, 'Poslať znova'));

    await waitFor(() => {
      expect(useUiStore.getState().folder).toEqual(agentRunFolder(PAPERCLIP_WORK));
    });
    const [first, second] = app.work.writes.start;
    expect(app.work.writes.start).toHaveLength(2);
    expect(second).toEqual(first);
  });

  it('shows the run that appeared and throws the text away only on request', async () => {
    app.work.started = UNCERTAIN;
    app.show();
    const dialog = await sendPaperclip();
    await within(dialog).findByText(/Neisté zadanie/);
    app.agents.overview = [
      agentSnapshot({
        source: 'paperclip',
        runs: [
          agentRun({
            source: 'paperclip',
            id: 'nova',
            title: 'Skontroluj preklady',
            work: PAPERCLIP_WORK,
            updatedAt: new Date().toISOString(),
          }),
        ],
      }),
    ];
    tap(actionIn(dialog, 'Skontrolovať'));
    await within(dialog).findByRole('button', { name: 'Otvoriť Skontroluj preklady' });
    expect(textOf(dialog).value).toBe(TEXT);
    tap(actionIn(dialog, 'Vzniklo, zahodiť text'));

    expect(textOf(dialog).value).toBe('');
    expect(app.work.writes.start).toHaveLength(1);
  });

  it('reports a new run that Relay cannot open yet', async () => {
    app.work.started = UNCERTAIN;
    app.show();
    const dialog = await sendPaperclip();
    await within(dialog).findByText(/Neisté zadanie/);
    const run = agentRun({
      source: 'paperclip',
      id: 'bez-detailu',
      title: 'Skontroluj preklady',
      updatedAt: new Date().toISOString(),
    });
    app.agents.overview = [agentSnapshot({ source: 'paperclip', runs: [run] })];
    tap(actionIn(dialog, 'Skontrolovať'));

    await within(dialog).findByText('Skontroluj preklady');
    expect(within(dialog).queryByText(/zatiaľ nie je žiadna nová úloha/)).toBeNull();
  });

  it('does not resend when the check itself failed', async () => {
    app.work.started = UNCERTAIN;
    app.agents.overview = [
      agentSnapshot({ source: 'paperclip', status: 'offline', detail: 'Server neodpovedá.' }),
    ];
    app.show();
    const dialog = await sendPaperclip();
    await within(dialog).findByText(/Neisté zadanie/);
    tap(actionIn(dialog, 'Skontrolovať'));
    await within(dialog).findByText(/Kontrola sa nepodarila. Server neodpovedá/);

    expect(within(dialog).queryByRole('button', { name: 'Poslať znova' })).toBeNull();
    tap(actionIn(dialog, 'Upraviť ako nové zadanie'));
    expect(textOf(dialog).readOnly).toBe(false);
    expect(textOf(dialog).value).toBe(TEXT);
  });

  it('shows the source as available again after a successful check', async () => {
    const outage = 'Paperclip odpovedal chybou 503.';
    app.work.started = UNCERTAIN;
    app.show();
    const dialog = await openDialog('paperclip');
    await waitForTargets(dialog, 'Firma');
    write(dialog, TEXT);
    app.work.targets = {
      ...TARGETS,
      paperclip: null,
      problems: { paperclip: { code: 'offline', message: outage } },
    };
    tap(actionIn(dialog, 'Zadať úlohu'));
    await within(dialog).findByText(new RegExp(outage));
    within(tile(dialog, 'Paperclip')).getByText('Nedostupné');

    app.work.targets = TARGETS;
    tap(actionIn(dialog, 'Skontrolovať'));
    await within(tile(dialog, 'Paperclip')).findByText('Úloha pre agenta');
    expect(within(dialog).queryByText(new RegExp(outage))).toBeNull();
    expect(app.work.writes.start).toHaveLength(1);
  });

  it('keeps the text after a refusal and starts again with a new key', async () => {
    app.show();
    const dialog = await openDialog('paperclip');
    await waitForTargets(dialog, 'Firma');
    write(dialog, TEXT);
    app.work.failure = { code: 'validation_failed', message: 'Agent neexistuje.' };
    tap(actionIn(dialog, 'Zadať úlohu'));
    await within(dialog).findByText('Úloha nevznikla. Agent neexistuje.');
    expect(textOf(dialog).value).toBe(TEXT);
    app.work.failure = null;
    app.work.started = UNCERTAIN;
    await tapWhenReady(dialog, 'Skúsiť znova');
    await waitForTargets(dialog, 'Firma');
    await tapWhenReady(dialog, 'Zadať úlohu');
    await waitFor(() => {
      expect(app.work.writes.start).toHaveLength(2);
    });

    const keys = app.work.writes.start.map(({ requestKey }) => requestKey);
    expect(new Set(keys).size).toBe(2);
    expect(textOf(dialog).value).toBe(TEXT);
  });

  it('keeps the first attempt and its key when a resend is refused, also after a restart', async () => {
    app.work.started = UNCERTAIN;
    app.show();
    const dialog = await sendPaperclip();
    await within(dialog).findByText(/Spojenie sa prerušilo/);
    tap(actionIn(dialog, 'Skontrolovať'));
    app.work.failure = { code: 'unauthorized', message: 'Prihlásenie vypršalo.' };
    await tapWhenFound(dialog, 'Poslať znova');
    await within(dialog).findByText(
      /O prvom odoslaní stále nevieme, či vyšlo. Ďalšie nevyšlo. Prihlásenie vypršalo/,
    );
    expect(textOf(dialog).readOnly).toBe(true);
    act(restartRelay);
    app.work.failure = null;
    app.work.started = { status: 'done', value: PAPERCLIP_WORK };
    tap(actionIn(dialog, 'Skontrolovať'));
    await tapWhenFound(dialog, 'Poslať znova');

    await waitFor(() => {
      expect(useUiStore.getState().folder).toEqual(agentRunFolder(PAPERCLIP_WORK));
    });
    const [first, ...later] = app.work.writes.start;
    expect(later.length).toBeGreaterThan(0);
    expect(later.every((write) => write.requestKey === first?.requestKey)).toBe(true);
    expect(later.at(-1)).toEqual(first);
  });

  it('says what the service created and continues it with the same key', async () => {
    const message = 'Úloha DEMO-7 je založená, ale súbor sa nepodarilo nahrať.';
    app.work.started = { status: 'uncertain', message };
    app.show();
    const dialog = await sendPaperclip();
    await within(dialog).findByText(/Úloha DEMO-7 je založená/);
    tap(actionIn(dialog, 'Skontrolovať'));
    app.work.started = { status: 'done', value: PAPERCLIP_WORK };
    await tapWhenFound(dialog, 'Poslať znova');

    await waitFor(() => {
      expect(app.work.writes.start).toHaveLength(2);
    });
    const [first, second] = app.work.writes.start;
    expect(second).toEqual(first);
  });

  it('treats a start interrupted by a restart as uncertain', async () => {
    const answer = gate();
    app.work.started = answer.wait().then(() => UNCERTAIN);
    app.show();
    const dialog = await sendPaperclip();
    await within(dialog).findByText('Zadávam…');
    tap(within(dialog).getAllByRole('button', { name: 'Zavrieť' })[0] ?? dialog);
    act(restartRelay);

    const reopened = await openDialog('hermes');
    await within(reopened).findByText(/Paperclip nepotvrdil, či úloha vznikla/);
    expect(tile(reopened, 'Paperclip').getAttribute('aria-checked')).toBe('true');
    expect(textOf(reopened).value).toBe(TEXT);
    expect(app.work.writes.start).toHaveLength(1);
  });

  it('tells the result in a toast after the dialog was closed', async () => {
    const answer = gate();
    app.work.started = answer.wait().then(() => ({ status: 'done', value: PAPERCLIP_WORK }));
    app.show();
    await sendPaperclip();
    press(document.activeElement ?? document.body, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    answer.open();

    await waitFor(() => {
      expect(useToastStore.getState().toast?.message).toBe('Úloha v Paperclipe vznikla.');
    });
    expect(textOf(await openDialog('paperclip')).value).toBe('');
  });

  it('leaves a way out when the source was hidden meanwhile', async () => {
    app.work.started = UNCERTAIN;
    app.show(['paperclip']);
    window.localStorage.setItem(
      'relay.new-work.draft',
      JSON.stringify({
        text: TEXT,
        writingId: crypto.randomUUID(),
        attempt: {
          source: 'paperclip',
          companyId: crypto.randomUUID(),
          agentId: crypto.randomUUID(),
          requestKey: crypto.randomUUID(),
          sourceKey: 'paperclip-1',
          sentAt: new Date().toISOString(),
          files: [],
          knownRuns: [],
        },
      }),
    );
    act(restartRelay);
    const dialog = await openDialog();
    tap(await within(dialog).findByRole('button', { name: 'Upraviť ako nové zadanie' }));

    expect(textOf(dialog).value).toBe(TEXT);
    within(dialog).getByText('Paperclip je skrytý. Vyber, komu má zadanie ísť.');
    expect(tile(dialog, 'Hermes').getAttribute('aria-checked')).toBe('false');
  });
});
