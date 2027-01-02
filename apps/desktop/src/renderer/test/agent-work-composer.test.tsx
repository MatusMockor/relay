// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { gate } from './features-support';
import { HERMES_WORK, PAPERCLIP_WORK } from './support/agent-work-bridge';
import { click, pressIn, typeInto } from './support/messenger';
import {
  field,
  inWork,
  openWork,
  resetWork,
  sendButton,
  settled,
  showWork,
} from './support/open-work';
import { hermesDetail, paperclipDetail, workStub } from './support/work-fixture';

const TEXT = 'Doplň aj cenu dopravy.';

const addFiles = (...files: readonly File[]) => {
  fireEvent.change(inWork().getByTestId('work-files'), { target: { files } });
};

const fileOf = (name: string, size = 3) =>
  new File([new Uint8Array(size)], name, { type: 'application/pdf' });

describe('writing to an agent', () => {
  beforeEach(resetWork);
  afterEach(resetWork);

  it('sends one reply with Enter and clears the field once it is done', async () => {
    const { stub } = workStub(paperclipDetail());
    await showWork(stub, PAPERCLIP_WORK);
    expect(field().placeholder).toBe('Napísať agentovi Analytik');
    typeInto(field(), TEXT);
    pressIn(field(), 'Enter');
    await waitFor(() => {
      expect(field().value).toBe('');
    });
    expect(stub.writes.reply).toMatchObject([{ ref: PAPERCLIP_WORK, text: TEXT, files: [] }]);
  });

  it('never sends with a held Enter and starts a new line with Shift+Enter', async () => {
    const { stub } = workStub(paperclipDetail());
    await showWork(stub, PAPERCLIP_WORK);
    typeInto(field(), TEXT);
    pressIn(field(), 'Enter', { repeat: true });
    pressIn(field(), 'Enter', { repeat: true, metaKey: true });
    pressIn(field(), 'Enter', { shiftKey: true });
    await settled();
    expect(stub.writes.reply).toEqual([]);
    expect(field().value).toBe(TEXT);
  });

  it('sends one request for a double click and while the first one is on its way', async () => {
    const { stub } = workStub(paperclipDetail());
    const answer = gate();
    stub.written = answer.wait().then(() => ({ status: 'done', value: null }));
    await showWork(stub, PAPERCLIP_WORK);
    typeInto(field(), TEXT);
    const send = sendButton();
    fireEvent.click(send, { detail: 1 });
    fireEvent.click(send, { detail: 2 });
    pressIn(field(), 'Enter');
    await settled();
    expect(stub.writes.reply).toHaveLength(1);
    expect(field().readOnly).toBe(true);
    expect(screen.getByText('Odosielam…')).toBeDefined();

    answer.open();
    await waitFor(() => {
      expect(field().value).toBe('');
    });
  });

  it('keeps the text after a refused reply and sends nothing by itself', async () => {
    const { stub } = workStub(paperclipDetail());
    stub.failure = { code: 'validation_failed', message: 'Úloha je uzavretá.' };
    await showWork(stub, PAPERCLIP_WORK);
    typeInto(field(), TEXT);
    click(sendButton());
    expect(await screen.findByText(/Správa sa neodoslala: Úloha je uzavretá/)).toBeDefined();
    await settled();
    expect(field().value).toBe(TEXT);
    expect(stub.writes.reply).toHaveLength(1);
  });

  it('keeps an unsent text with its own run', async () => {
    const { stub } = workStub(paperclipDetail(), hermesDetail());
    await showWork(stub, PAPERCLIP_WORK);
    typeInto(field(), TEXT);

    openWork(HERMES_WORK);
    await waitFor(() => {
      expect(field().placeholder).toBe('Napísať Hermesovi');
    });
    expect(field().value).toBe('');

    openWork(PAPERCLIP_WORK);
    await waitFor(() => {
      expect(field().value).toBe(TEXT);
    });
    expect(stub.writes.reply).toEqual([]);
  });

  it('refuses an empty file where the source would refuse it', async () => {
    const { stub } = workStub(paperclipDetail(), hermesDetail());
    await showWork(stub, PAPERCLIP_WORK);
    addFiles(fileOf('prazdny.pdf', 0));
    expect(await screen.findByText('Súbor prazdny.pdf je prázdny, nedá sa poslať.')).toBeDefined();
    expect(inWork().queryByRole('list', { name: 'Prílohy' })).toBeNull();

    openWork(HERMES_WORK);
    await waitFor(() => {
      expect(field().placeholder).toBe('Napísať Hermesovi');
    });
    addFiles(fileOf('prazdny.pdf', 0), new File([], 'graf.png', { type: 'image/png' }));
    const files = within(inWork().getByRole('list', { name: 'Prílohy' }));
    expect(files.getAllByRole('listitem')).toHaveLength(1);
    expect(files.getByText('prazdny.pdf')).toBeDefined();
    expect(await screen.findByText('Súbor graf.png je prázdny, nedá sa poslať.')).toBeDefined();
  });

  it('sends the attached files and refuses those over the limits', async () => {
    const { stub } = workStub(paperclipDetail());
    await showWork(stub, PAPERCLIP_WORK);
    addFiles(fileOf('velky.pdf', 10 * 1024 * 1024 + 1));
    expect(await screen.findByText('Súbor velky.pdf je väčší ako 10 MB.')).toBeDefined();

    addFiles(...['a', 'b', 'c', 'd', 'e', 'f'].map((name) => fileOf(`${name}.pdf`)));
    const files = inWork().getByRole('list', { name: 'Prílohy' });
    expect(within(files).getAllByRole('listitem')).toHaveLength(5);
    expect(await screen.findByText(/najviac 5 súborov/)).toBeDefined();

    click(within(files).getByRole('button', { name: /e\.pdf/ }));
    click(sendButton());
    await waitFor(() => {
      expect(stub.writes.reply).toHaveLength(1);
    });
    expect(stub.writes.reply[0]?.files.map(({ name }) => name)).toEqual([
      'a.pdf',
      'b.pdf',
      'c.pdf',
      'd.pdf',
    ]);
  });

  it('offers no files where the run does not take them', async () => {
    const { stub } = workStub(paperclipDetail({ acceptsFiles: false }));
    await showWork(stub, PAPERCLIP_WORK);
    expect(inWork().queryByRole('button', { name: 'Priložiť súbor' })).toBeNull();
  });

  it('says why nothing can be written, yet keeps a text that is there already', async () => {
    const reason = 'Úloha je uzavretá, komentovať sa nedá.';
    const { stub } = workStub(paperclipDetail());
    await showWork(stub, PAPERCLIP_WORK);
    typeInto(field(), TEXT);
    act(() => {
      stub.setDetail(paperclipDetail({ reply: { allowed: false, reason } }));
    });
    expect(inWork().getByText(reason)).toBeDefined();
    expect(field().value).toBe(TEXT);
    expect(sendButton().disabled).toBe(true);

    typeInto(field(), '');
    expect(inWork().queryByRole('textbox')).toBeNull();
    expect(inWork().getByText(reason)).toBeDefined();
  });

  it('stops a working run once', async () => {
    const { stub } = workStub(hermesDetail({ working: true, stopKey: 'run-1' }));
    await showWork(stub, HERMES_WORK);
    const stop = inWork().getByRole('button', { name: 'Zastaviť' });
    fireEvent.click(stop, { detail: 1 });
    fireEvent.click(stop, { detail: 2 });
    await settled();
    expect(stub.writes.stop).toEqual([{ ref: HERMES_WORK, stopKey: 'run-1' }]);
  });
});
