// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HERMES_WORK, PAPERCLIP_WORK } from './support/agent-work-bridge';
import { setListViewport, DEFAULT_LIST_VIEWPORT } from './support/list-geometry';
import { click } from './support/messenger';
import { conversation, inWork, resetWork, showWork } from './support/open-work';
import { block, frames, lineInView, list, scrollFeedTo, sidePanel } from './support/work-places';
import {
  ASSIGNMENT_ID,
  hermesDetail,
  myMessage,
  paperclipDetail,
  workDocument,
  workMessage,
  workStub,
} from './support/work-fixture';

const VIEWPORT = 600;
const WIDE = window.innerWidth;
const BACK = 'Späť na miesto';
const NEWEST = 'Na najnovšie';

const file = (id: string, canOpen = true) => ({
  id,
  name: `${id}.pdf`,
  size: 2048,
  mimeType: 'application/pdf',
  canOpen,
});

const manyMessages = (count: number) =>
  Array.from({ length: count }, (_, index) =>
    workMessage({ id: `message-${String(index)}`, markdown: `Správa ${String(index)}` }),
  );

const longTask = (count = 80) => {
  const { entries } = paperclipDetail();
  return paperclipDetail({ entries: [...entries.slice(0, 1), ...manyMessages(count)] });
};

const narrowWindow = (width: number) => {
  act(() => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
    fireEvent(window, new Event('resize'));
  });
};

describe('the overview of an opened run', () => {
  beforeEach(() => {
    resetWork();
    setListViewport(VIEWPORT);
  });
  afterEach(() => {
    setListViewport(DEFAULT_LIST_VIEWPORT);
    narrowWindow(WIDE);
    resetWork();
  });

  it('names the assignment, the last message and the newest outputs first', async () => {
    const { stub } = workStub(
      paperclipDetail({
        outputs: {
          items: [
            { kind: 'document', key: 'old', title: 'Starý návrh', at: '2026-12-20T09:00:00.000Z' },
          ],
          complete: true,
        },
        hasEarlier: true,
      }),
    );
    await showWork(stub, PAPERCLIP_WORK);
    expect(block('Zadanie').getByRole('button').textContent).toMatch(/^Porovnaj piatich/);
    expect(block('Posledná správa').getByRole('button').textContent).toMatch(
      /^Porovnanie piatich dodávateľov je uložené/,
    );
    const outputs = block('Dokumenty a súbory');
    expect(outputs.getAllByRole('button').map(({ title }) => title)).toEqual([
      workDocument().title,
      'Starý návrh',
    ]);
    expect(outputs.queryByText('Z načítanej časti')).toBeNull();
  });

  it('says when only a loaded part of the outputs is known', async () => {
    const { stub } = workStub(paperclipDetail({ hasEarlier: true }));
    stub.failure = { code: 'provider_error', message: 'Spojenie zlyhalo.' };
    await showWork(stub, PAPERCLIP_WORK);
    expect(block('Dokumenty a súbory').getByText('Z načítanej časti')).toBeDefined();
  });

  it('shows my last message of a conversation and only names a file it cannot open', async () => {
    const { stub } = workStub(
      hermesDetail({
        entries: [
          myMessage({ id: 'first', markdown: 'Prvá otázka' }),
          myMessage({ id: 'second', markdown: '**Druhá** otázka' }),
          workMessage({ id: 'answer', files: [file('vystup', false)] }),
        ],
      }),
    );
    await showWork(stub, HERMES_WORK);
    expect(block('Tvoja posledná správa').getByRole('button').textContent).toBe('Druhá otázka');
    click(block('Dokumenty a súbory').getByRole('button', { name: /vystup\.pdf/ }));
    expect(stub.writes.openFile).toEqual([]);
  });

  it('opens a file and a document from the panel', async () => {
    const { entries } = paperclipDetail();
    const { stub } = workStub(
      paperclipDetail({
        entries: [...entries, workMessage({ id: 'files', files: [file('cennik')] })],
      }),
    );
    stub.documents = { report: { title: 'Celý dokument', markdown: 'Obsah', at: null } };
    await showWork(stub, PAPERCLIP_WORK);
    click(block('Dokumenty a súbory').getByRole('button', { name: /cennik\.pdf/ }));
    await waitFor(() => {
      expect(stub.writes.openFile).toEqual([{ ref: PAPERCLIP_WORK, fileId: 'cennik' }]);
    });
    click(block('Dokumenty a súbory').getByRole('button', { name: /Päť dodávateľov/ }));
    await screen.findByRole('region', { name: 'Celý dokument' });
  });

  it('jumps to the assignment and returns to the place of reading', async () => {
    const { stub } = workStub(longTask());
    await showWork(stub, PAPERCLIP_WORK);
    await frames();
    scrollFeedTo(2_000);
    await frames();
    const line = lineInView();
    click(block('Zadanie').getByRole('button'));
    await frames();
    expect(list().scrollTop).toBeLessThan(100);
    expect(inWork().getByText(/Ak bude chýbať cenník/)).toBeDefined();
    click(inWork().getByRole('button', { name: BACK }));
    await frames();
    expect(lineInView()).toBe(line);
    expect(inWork().queryByRole('button', { name: BACK })).toBeNull();
  });

  it('returns to where reading ended, not to what came to the end since', async () => {
    const { stub } = workStub(longTask());
    await showWork(stub, PAPERCLIP_WORK);
    await frames();
    const line = lineInView();
    click(block('Zadanie').getByRole('button'));
    await frames();
    expect(inWork().queryByRole('button', { name: NEWEST })).toBeNull();
    act(() => {
      stub.setDetail(longTask(100));
    });
    await frames();
    expect(inWork().getByRole('button', { name: NEWEST })).toBeDefined();
    click(inWork().getByRole('button', { name: BACK }));
    await frames();
    expect(lineInView()).toBe(line);
    expect(inWork().getByRole('button', { name: NEWEST })).toBeDefined();
  });

  it('keeps the first place through more jumps', async () => {
    const { stub } = workStub(longTask());
    await showWork(stub, PAPERCLIP_WORK);
    await frames();
    scrollFeedTo(2_000);
    await frames();
    const line = lineInView();
    click(block('Zadanie').getByRole('button'));
    await frames();
    click(block('Posledná správa').getByRole('button'));
    await frames();
    expect(list().scrollTop).toBeGreaterThan(3_000);
    click(inWork().getByRole('button', { name: BACK }));
    await frames();
    expect(lineInView()).toBe(line);
  });

  it('shows an assignment above an unread history without loading it', async () => {
    const { stub } = workStub(paperclipDetail({ hasEarlier: true }));
    stub.failure = { code: 'provider_error', message: 'Spojenie zlyhalo.' };
    await showWork(stub, PAPERCLIP_WORK);
    const asked = stub.before.length;
    expect(conversation().querySelector(`[data-message="${ASSIGNMENT_ID}"]`)).toBeNull();
    click(block('Zadanie').getByRole('button'));
    const back = await screen.findByRole('button', { name: 'Späť na úlohu' });
    const page = within(back.closest('section') ?? document.body);
    expect(stub.before.length).toBe(asked);
    expect(page.getByText(/Ak bude chýbať cenník/)).toBeDefined();
    click(back);
    expect(screen.queryByText(/Ak bude chýbať cenník/)).toBeNull();
  });

  it('folds the overview into one line in a narrow window', async () => {
    const { stub } = workStub(longTask());
    await showWork(stub, PAPERCLIP_WORK);
    expect(inWork().queryByRole('button', { name: /^Zadanie · Posledná správa/ })).toBeNull();
    narrowWindow(720);
    const line = await inWork().findByRole('button', { name: /^Zadanie · Posledná správa/ });
    expect(line.getAttribute('aria-expanded')).toBe('false');
    click(line);
    click(within(inWork().getByRole('region', { name: 'Zadanie' })).getByRole('button'));
    await frames();
    expect(line.getAttribute('aria-expanded')).toBe('false');
    expect(list().scrollTop).toBeLessThan(100);
  });

  it('marks the panel as older data while the source is offline', async () => {
    const { stub } = workStub(paperclipDetail());
    await showWork(stub, PAPERCLIP_WORK);
    expect(sidePanel().queryByText(/^Staršie údaje/)).toBeNull();
    act(() => {
      stub.publish(PAPERCLIP_WORK, {
        type: 'problem',
        problem: { code: 'offline', message: 'Paperclip neodpovedá.' },
      });
    });
    expect(
      sidePanel().getByText(/^Staršie údaje z posledného čítania, dnes o \d{1,2}:00\.$/),
    ).toBeDefined();
    act(() => {
      stub.publish(PAPERCLIP_WORK, { type: 'recovered' });
    });
    expect(sidePanel().queryByText(/^Staršie údaje/)).toBeNull();
  });
});
