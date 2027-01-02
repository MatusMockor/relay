// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { reloadWorkComposers } from '../src/features/agent-work/composer/work-composer-store';
import { type AgentWorkBridgeStub, PAPERCLIP_WORK } from './support/agent-work-bridge';
import { click, typeInto } from './support/messenger';
import { field, inWork, resetWork, sendButton, settled, showWork } from './support/open-work';
import { paperclipDetail, workStub } from './support/work-fixture';

const TEXT = 'Doplň aj cenu dopravy.';
const UNSURE = { status: 'uncertain', message: 'Spojenie spadlo počas odosielania.' } as const;

const button = (name: string) => inWork().getByRole('button', { name });
const noButton = (name: string) => {
  expect(inWork().queryByRole('button', { name })).toBeNull();
};

const fileOf = (name: string, content = 'cena') =>
  new File([content], name, { type: 'application/pdf' });

const addFiles = (...files: readonly File[]) => {
  fireEvent.change(inWork().getByTestId('work-files'), { target: { files } });
};

const sendUnsure = async (stub: AgentWorkBridgeStub, ...files: readonly File[]) => {
  stub.written = UNSURE;
  await showWork(stub, PAPERCLIP_WORK);
  typeInto(field(), TEXT);
  addFiles(...files);
  click(sendButton());
  await screen.findByText(/Neisté odoslanie/);
};

const restart = () => {
  act(reloadWorkComposers);
};

const check = async () => {
  click(button('Skontrolovať'));
  await waitFor(() => {
    expect(button('Poslať znova')).toBeDefined();
  });
};

describe('an unconfirmed reply after a restart', () => {
  beforeEach(resetWork);
  afterEach(resetWork);

  it('goes again under the same key once the same files are attached', async () => {
    const { stub } = workStub(paperclipDetail());
    await sendUnsure(stub, fileOf('cennik.pdf'), fileOf('plan.pdf'));
    restart();
    await check();
    expect(inWork().getByText(/prilož tie isté súbory: cennik\.pdf, plan\.pdf\./)).toBeDefined();
    expect(button('Poslať znova')).toHaveProperty('disabled', true);
    expect(button('Napísať ako novú')).toBeDefined();

    addFiles(fileOf('cennik.pdf', 'ina!'));
    await screen.findByText('Súbor cennik.pdf nie je ten, ktorý sa posielal.');
    addFiles(fileOf('cennik.pdf'));
    await screen.findByText(/prilož tie isté súbory: plan\.pdf\./);
    expect(button('Poslať znova')).toHaveProperty('disabled', true);
    addFiles(fileOf('plan.pdf'));
    await waitFor(() => {
      expect(button('Poslať znova')).toHaveProperty('disabled', false);
    });
    const chips = within(inWork().getByRole('list', { name: 'Prílohy' }));
    expect(chips.getAllByRole('listitem')).toHaveLength(2);

    stub.written = { status: 'done', value: null };
    click(button('Poslať znova'));
    await waitFor(() => {
      expect(field().value).toBe('');
    });
    const [first, second] = stub.writes.reply;
    expect(stub.writes.reply).toHaveLength(2);
    expect(first?.repeated).toBe(false);
    expect(second).toEqual({ ...first, repeated: true });
  });

  it('never goes to another setup of the source, only as a new message', async () => {
    const { stub } = workStub(paperclipDetail());
    await sendUnsure(stub);
    act(() => {
      stub.setDetail(paperclipDetail({ sourceKey: 'paperclip-2', replyKey: 'other' }));
    });
    restart();
    expect(inWork().getByText(/patrí inému nastaveniu zdroja/)).toBeDefined();
    expect(field().value).toBe(TEXT);
    ['Skontrolovať', 'Poslať znova', 'Rozumiem'].forEach(noButton);

    act(() => {
      stub.setDetail(paperclipDetail());
    });
    expect(button('Skontrolovať')).toBeDefined();
    act(() => {
      stub.setDetail(paperclipDetail({ sourceKey: 'paperclip-2', replyKey: 'other' }));
    });
    click(button('Napísať ako novú'));
    await settled();
    expect(stub.writes.reply).toHaveLength(1);

    stub.written = { status: 'done', value: null };
    click(button('Rozumiem'));
    click(sendButton());
    await waitFor(() => {
      expect(field().value).toBe('');
    });
    const [first, second] = stub.writes.reply;
    expect([first?.sourceKey, second?.sourceKey]).toEqual(['paperclip-1', 'paperclip-2']);
    expect(second?.requestKey).not.toBe(first?.requestKey);
  });

  it('says that only the address changed when the new message does the same', async () => {
    const detail = (sourceKey: string, key: string) =>
      paperclipDetail({ sourceKey, replyKey: `${sourceKey}.${key}` });
    const { stub } = workStub(detail('paperclip-1', 'open'));
    await sendUnsure(stub);
    act(() => {
      stub.setDetail(detail('paperclip-2', 'open'));
    });
    click(button('Napísať ako novú'));
    const notice = inWork()
      .getByText(/Zdroj má medzitým inú adresu\./)
      .closest('[role="alert"]');
    expect(notice?.textContent).toContain('Zdroj má medzitým inú adresu. Správa pôjde na tú novú.');
    expect(inWork().queryByText(/zmenilo, čo správa urobí/)).toBeNull();
    expect(sendButton().disabled).toBe(true);

    act(() => {
      stub.setDetail(detail('paperclip-2', 'closed'));
    });
    expect(inWork().getByText(/Medzitým sa zmenilo, čo správa urobí\./)).toBeDefined();
    act(() => {
      stub.setDetail(detail('paperclip-2', 'open'));
    });
    stub.written = { status: 'done', value: null };
    click(button('Rozumiem'));
    click(sendButton());
    await waitFor(() => {
      expect(stub.writes.reply.at(-1)).toMatchObject({
        sourceKey: 'paperclip-2',
        replyKey: 'paperclip-2.open',
        repeated: false,
      });
    });
  });

  it('keeps its setup when the check was done before the setup changed', async () => {
    const { stub } = workStub(paperclipDetail());
    await sendUnsure(stub);
    await check();
    act(() => {
      stub.setDetail(paperclipDetail({ sourceKey: 'paperclip-2' }));
    });
    noButton('Poslať znova');
    expect(stub.writes.reply).toHaveLength(1);
  });
});
