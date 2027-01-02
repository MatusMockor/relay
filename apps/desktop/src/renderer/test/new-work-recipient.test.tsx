// @vitest-environment jsdom
import type { AgentWorkTargets } from '@relay/shared';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GONE, WORK_COPY } from '../src/features/new-work/agent/work-copy';
import { gate } from './support/gate';
import {
  actionIn,
  ANALYST,
  COMPANY,
  newWorkFixture,
  type NewWorkFixture,
  openDialog,
  OTHER_COMPANY,
  pick,
  pickedIn,
  resetNewWork,
  restartRelay,
  SOURCE_KEYS,
  tap,
  tapWhenReady,
  TARGETS,
  TESTER,
  textOf,
  tile,
  waitForTargets,
  write,
  WRITER,
} from './support/new-work';

const TEXT = 'Porovnaj dve ponuky.';
const REDACTOR = { id: WRITER, name: 'Redaktor', paused: false, role: 'Texty' };
const PAUSED_TESTER = { id: TESTER, name: 'Tester', paused: true, role: 'Kontrola' };
const companyWith = (agents: readonly (typeof REDACTOR)[]): AgentWorkTargets => ({
  ...TARGETS,
  paperclip: [{ companyId: COMPANY, name: 'Ukážková firma', agents: [...agents] }],
});

let app: NewWorkFixture;

beforeEach(() => {
  resetNewWork();
  app = newWorkFixture();
});

afterEach(resetNewWork);

const agentField = (dialog: HTMLElement) =>
  within(dialog).getByRole<HTMLInputElement>('combobox', { name: 'Agent' });

const offered = (): string[] =>
  within(screen.getByRole('listbox', { name: 'Agent' }))
    .getAllByRole('option')
    .map((item) => item.textContent);

const close = (dialog: HTMLElement): void => {
  tap(within(dialog).getAllByRole('button', { name: 'Zavrieť' })[0] ?? dialog);
};

describe('opening new work for a known recipient', () => {
  it('chooses the profile of the conversation it came from', async () => {
    app.show();
    const dialog = await openDialog('hermes', { profile: 'vyskum' });
    await waitForTargets(dialog, 'Profil');

    expect(pickedIn(dialog, 'Profil')).toBe('Výskum');
    write(dialog, TEXT);
    await tapWhenReady(dialog, 'Začať rozhovor');
    await waitFor(() => {
      expect(app.work.writes.start[0]?.work).toMatchObject({ profile: 'vyskum' });
    });
  });

  it('chooses the company and the agent and lets the owner change them', async () => {
    app.show();
    const dialog = await openDialog('paperclip', { companyId: COMPANY, agentId: TESTER });
    await waitForTargets(dialog, 'Agent');
    expect([pickedIn(dialog, 'Firma'), pickedIn(dialog, 'Agent')]).toEqual([
      'Ukážková firma',
      'Tester',
    ]);

    pick(dialog, 'Firma', 'Druhá firma');
    expect(pickedIn(dialog, 'Agent')).toBe('Analytik');
  });

  it('finds the company by the agent alone', async () => {
    app.show();
    const dialog = await openDialog('paperclip', { agentId: ANALYST });
    await waitForTargets(dialog, 'Agent');

    expect(pickedIn(dialog, 'Firma')).toBe('Druhá firma');
    expect(pickedIn(dialog, 'Agent')).toBe('Analytik');
  });

  it('asks when that recipient does not exist', async () => {
    app.show();
    const dialog = await openDialog('hermes', { profile: 'zmazany' });
    await waitForTargets(dialog, 'Profil');
    write(dialog, TEXT);

    within(dialog).getByText(GONE.hermes);
    expect(pickedIn(dialog, 'Profil')).toBe('Vyber');
    expect(actionIn(dialog, 'Začať rozhovor').disabled).toBe(true);
    pick(dialog, 'Profil', 'Predvolený');
    expect(within(dialog).queryByText(GONE.hermes)).toBeNull();
    expect(actionIn(dialog, 'Začať rozhovor').disabled).toBe(false);
  });

  it('says it next to the choice, above the text, until the owner chooses', async () => {
    app.show();
    const dialog = await openDialog('hermes', { profile: 'zmazany' });
    await waitForTargets(dialog, 'Profil');
    const message = await within(dialog).findByText(GONE.hermes);
    const text = within(dialog).getByRole('textbox', { name: 'Zadanie' });

    expect(message.compareDocumentPosition(text)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(within(dialog).queryByText(WORK_COPY.hermes.note)).toBeNull();
    pick(dialog, 'Profil', 'Výskum');
    within(dialog).getByText(WORK_COPY.hermes.note);
  });

  it('keeps that recipient for the text when the dialog opens again', async () => {
    app.show();
    const first = await openDialog('paperclip', { companyId: OTHER_COMPANY, agentId: ANALYST });
    await waitForTargets(first, 'Agent');
    write(first, TEXT);
    close(first);
    const second = await openDialog();
    await waitForTargets(second, 'Agent');

    expect(tile(second, 'Paperclip').getAttribute('aria-checked')).toBe('true');
    expect(pickedIn(second, 'Agent')).toBe('Analytik');
  });
});

describe('a recipient that vanished', () => {
  const writeFor = async (): Promise<void> => {
    app.work.targets = companyWith([REDACTOR, PAUSED_TESTER]);
    app.show();
    const dialog = await openDialog('paperclip');
    await waitForTargets(dialog, 'Agent');
    expect(pickedIn(dialog, 'Agent')).toBe('Redaktor');
    write(dialog, TEXT);
    close(dialog);
  };

  it('asks for a new agent and sends nothing to another one', async () => {
    await writeFor();
    app.work.targets = companyWith([PAUSED_TESTER]);
    act(restartRelay);
    const dialog = await openDialog();
    await within(dialog).findByText(GONE.paperclip);

    expect(textOf(dialog).value).toBe(TEXT);
    expect(pickedIn(dialog, 'Agent')).toBe('Vyber agenta');
    expect(actionIn(dialog, 'Zadať úlohu').disabled).toBe(true);
    pick(dialog, 'Agent', 'Tester');
    await tapWhenReady(dialog, 'Zadať úlohu');
    await waitFor(() => {
      expect(app.work.writes.start[0]?.work).toMatchObject({ agentId: TESTER });
    });
  });

  it('keeps the shown agent when a later list starts with another one', async () => {
    await writeFor();
    app.work.targets = companyWith([{ ...PAUSED_TESTER, paused: false }, REDACTOR]);
    const dialog = await openDialog();
    await waitFor(() => {
      expect(app.work.asked.filter((name) => name === 'targets').length).toBeGreaterThan(2);
    });
    await waitForTargets(dialog, 'Agent');

    expect(pickedIn(dialog, 'Agent')).toBe('Redaktor');
  });
});

describe('the list of agents', () => {
  it('filters while typing and shows the role and the pause', async () => {
    app.work.targets = companyWith([REDACTOR, PAUSED_TESTER]);
    app.show();
    const dialog = await openDialog('paperclip');
    await waitForTargets(dialog, 'Agent');
    tap(agentField(dialog));
    expect(offered()).toEqual(['RedaktorTexty', 'TesterKontrola · pozastavený']);

    fireEvent.change(agentField(dialog), { target: { value: 'kontr' } });
    expect(offered()).toEqual(['TesterKontrola · pozastavený']);
    fireEvent.change(agentField(dialog), { target: { value: 'nikto' } });
    expect(screen.queryByRole('listbox', { name: 'Agent' })).toBeNull();
    screen.getByText('Nič sa nenašlo');
  });

  it('offers the agent used last first', async () => {
    app.work.targets = companyWith([REDACTOR, PAUSED_TESTER]);
    app.show();
    const first = await openDialog('paperclip');
    await waitForTargets(first, 'Agent');
    pick(first, 'Agent', 'Tester');
    write(first, TEXT);
    await tapWhenReady(first, 'Zadať úlohu');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    act(restartRelay);
    const second = await openDialog('paperclip');
    await waitForTargets(second, 'Agent');
    tap(agentField(second));

    expect(offered()[0]).toContain('Tester');
  });
});

const OFFLINE: AgentWorkTargets = {
  hermes: null,
  paperclip: null,
  problems: { hermes: { code: 'offline', message: 'Hermes teraz neodpovedá.' } },
};

describe('sources that answer on their own', () => {
  const only = (source: 'hermes' | 'paperclip'): AgentWorkTargets => ({
    hermes: null,
    paperclip: null,
    [source]: TARGETS[source],
    sourceKeys: { [source]: SOURCE_KEYS[source] },
  });

  it('starts Hermes while Paperclip still loads and keeps what the owner chose', async () => {
    const held = gate();
    app.work.targetsOf = async (source) => {
      if (source === 'paperclip') {
        await held.wait();
      }
      return only(source);
    };
    app.show();
    const dialog = await openDialog('hermes');
    await waitForTargets(dialog, 'Profil');
    pick(dialog, 'Profil', 'Výskum');
    write(dialog, TEXT);
    held.open();
    await waitFor(() => {
      expect(app.work.asked.filter((name) => name === 'targets')).toHaveLength(2);
    });

    expect(pickedIn(dialog, 'Profil')).toBe('Výskum');
    expect(actionIn(dialog, 'Začať rozhovor').disabled).toBe(false);
    tap(tile(dialog, 'Paperclip'));
    await waitForTargets(dialog, 'Firma');
  });

  it('keeps Paperclip usable when reading Hermes fails', async () => {
    app.work.targetsOf = (source) => Promise.resolve(source === 'hermes' ? OFFLINE : only(source));
    app.show();
    const dialog = await openDialog('paperclip');
    await waitForTargets(dialog, 'Firma');

    expect(tile(dialog, 'Paperclip').textContent).toBe('PaperclipÚloha pre agenta');
    await waitFor(() => {
      expect(tile(dialog, 'Hermes').textContent).toBe('HermesNedostupné');
    });
  });
});
