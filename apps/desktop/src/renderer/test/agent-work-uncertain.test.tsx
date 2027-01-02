// @vitest-environment jsdom
import { act, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type AgentWorkBridgeStub, HERMES_WORK, PAPERCLIP_WORK } from './support/agent-work-bridge';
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
import { hermesDetail, myMessage, paperclipDetail, workStub } from './support/work-fixture';

const TEXT = 'Doplň aj cenu dopravy.';
const UNSURE = { status: 'uncertain', message: 'Spojenie spadlo počas odosielania.' } as const;

const button = (name: string) => inWork().getByRole('button', { name });

const sendUnsure = async (stub: AgentWorkBridgeStub) => {
  stub.written = UNSURE;
  await showWork(stub, PAPERCLIP_WORK);
  typeInto(field(), TEXT);
  click(sendButton());
  expect(await screen.findByText(/Neisté odoslanie/)).toBeDefined();
};

const delivered = (requestKey: string | null) => {
  const detail = paperclipDetail();
  return {
    ...detail,
    entries: [
      ...detail.entries,
      myMessage({ id: 'sent', at: '2026-12-29T11:00:00.000Z', markdown: TEXT, requestKey }),
    ],
  };
};

describe('a reply nobody confirmed', () => {
  beforeEach(resetWork);
  afterEach(resetWork);

  it('keeps the text, locks it and offers only the check at first', async () => {
    const { stub } = workStub(paperclipDetail());
    await sendUnsure(stub);
    expect(field().value).toBe(TEXT);
    expect(field().readOnly).toBe(true);
    expect(sendButton().disabled).toBe(true);
    expect(inWork().queryByRole('button', { name: 'Poslať znova' })).toBeNull();
    pressIn(field(), 'Enter');
    await settled();
    expect(stub.writes.reply).toHaveLength(1);
  });

  it('sends again only after the check and with the same key', async () => {
    const { stub } = workStub(paperclipDetail());
    await sendUnsure(stub);
    click(button('Skontrolovať'));
    await waitFor(() => {
      expect(button('Poslať znova')).toBeDefined();
    });
    expect(inWork().getByText(/tú istú správu, Paperclip ju nezdvojí/)).toBeDefined();
    expect(stub.writes.reply).toHaveLength(1);

    stub.written = { status: 'done', value: null };
    click(button('Poslať znova'));
    await waitFor(() => {
      expect(field().value).toBe('');
    });
    const keys = stub.writes.reply.map(({ requestKey }) => requestKey);
    expect(keys).toHaveLength(2);
    expect(new Set(keys).size).toBe(1);
  });

  it('clears the field when the run shows the message under its key', async () => {
    const { stub } = workStub(paperclipDetail());
    await sendUnsure(stub);
    stub.setDetail(delivered(stub.writes.reply[0]?.requestKey ?? null));
    await waitFor(() => {
      expect(field().value).toBe('');
    });
    expect(screen.getByText('Správa dorazila.')).toBeDefined();
    expect(stub.writes.reply).toHaveLength(1);
  });

  it('never takes another message with the same text for a delivery', async () => {
    const { stub } = workStub(paperclipDetail());
    await sendUnsure(stub);
    act(() => {
      stub.setDetail(delivered(null));
    });
    click(button('Skontrolovať'));
    await waitFor(() => {
      expect(button('Poslať znova')).toBeDefined();
    });
    expect(inWork().getByText(/nie je potvrdenie, že dorazila/)).toBeDefined();
    expect(field().value).toBe(TEXT);
  });

  it('stays uncertain under the same key when the repeat is refused', async () => {
    const { stub } = workStub(paperclipDetail());
    await sendUnsure(stub);
    const repeat = async () => {
      click(button('Skontrolovať'));
      await waitFor(() => {
        expect(button('Poslať znova')).toBeDefined();
      });
      click(button('Poslať znova'));
      await settled();
    };
    stub.failure = { code: 'conflict', message: 'Úloha je zamknutá.' };
    await repeat();
    expect(inWork().getByText(/Opakovanie neprešlo: Úloha je zamknutá\./)).toBeDefined();
    expect(field().value).toBe(TEXT);
    expect(field().readOnly).toBe(true);
    expect(sendButton().disabled).toBe(true);

    stub.failure = null;
    stub.written = { status: 'done', value: null };
    await repeat();
    expect(field().value).toBe('');
    const keys = stub.writes.reply.map(({ requestKey }) => requestKey);
    expect(keys).toHaveLength(3);
    expect(new Set(keys).size).toBe(1);
  });

  it('stays uncertain after leaving the run', async () => {
    const { stub } = workStub(paperclipDetail(), hermesDetail());
    await sendUnsure(stub);
    openWork(HERMES_WORK);
    await waitFor(() => {
      expect(field().placeholder).toBe('Napísať Hermesovi');
    });
    expect(inWork().queryByText(/Neisté odoslanie/)).toBeNull();

    openWork(PAPERCLIP_WORK);
    await screen.findByText(/Neisté odoslanie/);
    expect(field().value).toBe(TEXT);
    expect(field().readOnly).toBe(true);
    expect(stub.writes.reply).toHaveLength(1);
  });

  it('says that the check failed while the source is silent', async () => {
    const { stub } = workStub(paperclipDetail());
    await sendUnsure(stub);
    click(button('Skontrolovať'));
    act(() => {
      stub.publish(PAPERCLIP_WORK, {
        type: 'problem',
        problem: { code: 'offline', message: 'Server neodpovedá.' },
      });
    });
    await waitFor(() => {
      expect(screen.queryByText(/Overiť sa to nepodarilo/)).not.toBeNull();
    });
    expect(inWork().queryByRole('button', { name: 'Poslať znova' })).toBeNull();
    expect(field().value).toBe(TEXT);
  });

  it('throws the text away only when asked to', async () => {
    const { stub } = workStub(paperclipDetail());
    await sendUnsure(stub);
    click(button('Odišla, zahodiť text'));
    expect(field().value).toBe('');
    expect(stub.writes.reply).toHaveLength(1);
  });
});
