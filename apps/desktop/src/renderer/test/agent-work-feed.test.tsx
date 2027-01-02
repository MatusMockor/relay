// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setUi, useUiStore } from '../src/state/ui-store';
import { HERMES_WORK, PAPERCLIP_WORK } from './support/agent-work-bridge';
import { click } from './support/messenger';
import {
  conversation,
  field,
  openWork,
  renderWith,
  resetWork,
  settled,
  showWork,
  untilWatching,
} from './support/open-work';
import { press } from './support/render-next';
import {
  ASSIGNMENT_ID,
  hermesDetail,
  myMessage,
  paperclipDetail,
  workMessage,
  workStep,
  workStub,
} from './support/work-fixture';

const HERMES = { kind: 'agent', name: 'Hermes' } as const;
const REPORT = 'Päť dodávateľov po oboch skúškach';
const HELD = 'Rad je pozastavený, táto správa v ňom čaká';

const priceList = (canOpen: boolean) => ({
  id: 'file-1',
  name: 'cennik.pdf',
  size: 2048,
  mimeType: 'application/pdf',
  canOpen,
});

const feed = () => within(screen.getByRole('feed'));
const rows = () => feed().getAllByRole('article');

describe('the feed of a run', () => {
  beforeEach(resetWork);
  afterEach(resetWork);

  it('puts the assignment first, shortened until the whole is asked for', async () => {
    const { stub } = workStub(paperclipDetail());
    await showWork(stub, PAPERCLIP_WORK);
    expect(rows()[0]?.getAttribute('aria-label')).toMatch(/^Ty, /);
    expect(feed().queryByText(/Ak bude chýbať cenník/)).toBeNull();
    click(feed().getByRole('button', { name: 'Zobraziť celé zadanie' }));
    expect(feed().getByText(/Ak bude chýbať cenník/)).toBeDefined();
  });

  it('keeps the steps of an agent quiet until their details are asked for', async () => {
    const { stub } = workStub(hermesDetail());
    await showWork(stub, HERMES_WORK);
    expect(feed().getByText('Prečítal 12 úloh')).toBeDefined();
    expect(feed().queryByText('GET /issues?state=open')).toBeNull();
    const details = feed().getByRole('button', { name: 'Podrobnosti' });
    expect(details.getAttribute('aria-expanded')).toBe('false');
    click(details);
    expect(feed().getByText('GET /issues?state=open')).toBeDefined();
    click(feed().getByRole('button', { name: 'Skryť podrobnosti' }));
    expect(feed().queryByText('GET /issues?state=open')).toBeNull();
  });

  it('grows the answer that is being written and finishes it in place', async () => {
    const { stub } = workStub(hermesDetail({ working: true }));
    await showWork(stub, HERMES_WORK);
    const answer = (markdown: string, streaming: boolean) => {
      act(() => {
        stub.publish(HERMES_WORK, {
          type: 'entry',
          entry: workMessage({
            id: 'live',
            author: HERMES,
            at: '2026-12-29T09:40:00.000Z',
            markdown,
            streaming,
          }),
        });
      });
    };
    const before = rows().length;
    answer('Prvá', true);
    answer('Prvá časť', true);
    expect(rows().length - before).toBeLessThanOrEqual(1);
    expect(feed().getByText('Prvá časť').closest('article')?.getAttribute('aria-busy')).toBe(
      'true',
    );
    answer('Prvá časť a **koniec**.', false);
    expect(feed().getByText('koniec').closest('article')?.hasAttribute('aria-busy')).toBe(false);
  });

  it('loads older entries on demand and keeps them when the run changes', async () => {
    const { stub } = workStub(hermesDetail({ hasEarlier: true }));
    stub.page = {
      entries: [myMessage({ id: 'older', at: '2026-12-28T09:00:00.000Z', markdown: 'Staršia' })],
      hasEarlier: false,
    };
    await showWork(stub, HERMES_WORK);
    await waitFor(() => {
      expect(feed().getByText('Staršia')).toBeDefined();
    });
    expect(stub.asked.filter((name) => name === 'earlier')).toHaveLength(1);
    act(() => {
      stub.setDetail(hermesDetail({ hasEarlier: true, state: 'done' }));
    });
    expect(feed().getByText('Staršia')).toBeDefined();
  });

  it('lets go of rows the source dropped unless older ones were loaded', async () => {
    const entries = ['Prvá', 'Druhá', 'Tretia'].map((markdown) =>
      workMessage({ id: markdown, author: HERMES, markdown }),
    );
    const { stub } = workStub(hermesDetail({ entries }));
    await showWork(stub, HERMES_WORK);
    act(() => {
      stub.setDetail(hermesDetail({ entries: entries.slice(1), hasEarlier: true }));
    });
    await settled();
    expect(feed().queryByText('Prvá')).toBeNull();
    expect(feed().getByText('Druhá')).toBeDefined();
  });

  it('shows the current assignment above the loaded history', async () => {
    const { entries } = paperclipDetail();
    const comments = entries.filter(({ id }) => id !== ASSIGNMENT_ID);
    const latest = (markdown: string) =>
      paperclipDetail({
        entries: [myMessage({ id: ASSIGNMENT_ID, markdown }), ...comments],
        hasEarlier: true,
      });
    const { stub } = workStub(latest('Prvé zadanie'));
    stub.page = {
      entries: [
        myMessage({ id: ASSIGNMENT_ID, markdown: 'Dávne zadanie' }),
        workMessage({ id: 'older', markdown: 'Staršia správa' }),
      ],
      hasEarlier: false,
    };
    await showWork(stub, PAPERCLIP_WORK);
    await waitFor(() => {
      expect(feed().getByText('Staršia správa')).toBeDefined();
    });
    const texts = () => rows().map(({ textContent }) => textContent);
    expect(stub.before).toEqual(['comment-1']);
    expect(texts()[0]).toContain('Prvé zadanie');
    expect(texts()[1]).toContain('Staršia správa');

    act(() => {
      stub.setDetail(latest('Zmenené zadanie'));
    });
    expect(texts()[0]).toContain('Zmenené zadanie');
    expect(texts()[1]).toContain('Staršia správa');
    expect(texts().join(' ')).not.toMatch(/Prvé zadanie|Dávne zadanie/);
  });

  it('opens a received file only after a click', async () => {
    const files = [priceList(true)];
    const { stub } = workStub(paperclipDetail({ entries: [workMessage({ id: 'a', files })] }));
    await showWork(stub, PAPERCLIP_WORK);
    expect(stub.writes.openFile).toEqual([]);
    click(feed().getByRole('button', { name: /Otvoriť cennik\.pdf/ }));
    await settled();
    expect(stub.writes.openFile).toEqual([{ ref: PAPERCLIP_WORK, fileId: 'file-1' }]);
  });

  it('only names a file that cannot be opened from Relay', async () => {
    const files = [
      priceList(false),
      { ...priceList(false), id: 'file-2', name: 'graf.png', size: null },
    ];
    const { stub } = workStub(hermesDetail({ entries: [workMessage({ id: 'a', files })] }));
    await showWork(stub, HERMES_WORK);
    const listed = within(feed().getByRole('list', { name: 'Prílohy' }));
    expect(listed.getAllByRole('listitem').map(({ textContent }) => textContent)).toEqual([
      expect.stringMatching(/cennik\.pdf2 kB$/),
      expect.stringMatching(/graf\.png$/),
    ]);
    expect(listed.queryByRole('button')).toBeNull();
    click(listed.getByText('cennik.pdf'));
    await settled();
    expect(stub.writes.openFile).toEqual([]);
  });

  it('says that the queue is held next to the messages, not among the steps', async () => {
    const entries = [
      workStep({ id: 'tool-1', detail: 'terminal: ls' }),
      workStep({ id: 'stopped', label: 'Hermes prácu nedokončil', state: 'failed' }),
      workStep({ id: 'queue:held', at: null, label: HELD }),
      myMessage({ id: 'queued', at: null, markdown: 'Ešte toto' }),
    ];
    const { stub } = workStub(hermesDetail({ entries }));
    await showWork(stub, HERMES_WORK);
    expect(feed().getByText(/2 kroky, 1 zlyhal/)).toBeDefined();
    expect(
      rows()
        .slice(-2)
        .map(({ textContent }) => textContent),
    ).toEqual([expect.stringContaining(HELD), expect.stringContaining('Ešte toto')]);
  });

  it('opens a whole document inside Relay and returns to the same place', async () => {
    const { stub } = workStub(paperclipDetail());
    stub.documents = { report: { title: REPORT, markdown: 'Celý text **správy**.', at: null } };
    await showWork(stub, PAPERCLIP_WORK);
    const opener = feed().getByRole('button', { name: `Otvoriť celé: ${REPORT}` });
    act(() => {
      opener.focus();
    });
    click(opener);
    const page = (await screen.findByText('správy')).closest('section');
    expect(page?.getAttribute('aria-label')).toBe(REPORT);
    expect(document.activeElement).toBe(page);
    expect(conversation().hasAttribute('inert')).toBe(true);

    press('Escape');
    expect(screen.queryByText('správy')).toBeNull();
    expect(useUiStore.getState().folder).toMatchObject({ kind: 'agentRun' });
    await waitFor(() => {
      expect(document.activeElement).toBe(opener);
    });
    expect(stub.watching).toEqual([PAPERCLIP_WORK]);
  });

  it('says when a document cannot be read and tries again', async () => {
    const { stub } = workStub(paperclipDetail());
    await showWork(stub, PAPERCLIP_WORK);
    stub.failure = { code: 'provider_error', message: 'Server neodpovedá.' };
    act(() => {
      setUi({ workDocument: 'report' });
    });
    await screen.findByText('Dokument sa nenačítal');
    stub.failure = null;
    stub.documents = { report: { title: REPORT, markdown: 'Celý text.', at: null } };
    fireEvent.click(screen.getByRole('button', { name: 'Skúsiť znova' }));
    expect(await screen.findByText('Celý text.')).toBeDefined();
  });

  it('opens a resolvable link inside Relay and leaves the others as text', async () => {
    const markdown = '[úloha](/UKA/issues/UKA-7#document-report) a [nič](/UKA/issues/UKA-404)';
    const { stub } = workStub(
      paperclipDetail({ entries: [workMessage({ id: 'links', markdown })] }),
      hermesDetail(),
    );
    stub.links = { '/UKA/issues/UKA-7#document-report': HERMES_WORK };
    await showWork(stub, PAPERCLIP_WORK);
    const link = await feed().findByRole('button', { name: 'úloha' });
    expect(feed().getByText('nič').tagName).toBe('SPAN');
    click(link);
    await untilWatching(stub, [HERMES_WORK]);
    expect(useUiStore.getState()).toMatchObject({ workDocument: 'report' });
  });

  it('moves between messages with the arrows', async () => {
    const { stub } = workStub(
      hermesDetail({ entries: [workStep({ id: 's' }), ...hermesDetail().entries] }),
    );
    await showWork(stub, HERMES_WORK);
    const last = rows().at(-1);
    act(() => {
      last?.focus();
    });
    fireEvent.keyDown(last ?? document.body, { key: 'ArrowUp' });
    await waitFor(() => {
      expect(document.activeElement).toBe(rows().at(-2));
    });
  });

  it('focuses the composer with r', async () => {
    const { stub } = workStub(hermesDetail());
    await showWork(stub, HERMES_WORK);
    press('r');
    await waitFor(() => {
      expect(document.activeElement).toBe(field());
    });
  });

  it('says that an empty run has no message yet', async () => {
    const { stub } = workStub(hermesDetail({ entries: [], requests: [] }));
    renderWith(stub);
    openWork(HERMES_WORK);
    expect(await screen.findByText('Zatiaľ tu nie je žiadna správa.')).toBeDefined();
    expect(field().placeholder).toBe('Napísať Hermesovi');
  });
});
