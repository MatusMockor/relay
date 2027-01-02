// @vitest-environment jsdom
import type { AgentWorkRequest } from '@relay/shared';
import { act, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type AgentWorkBridgeStub, HERMES_WORK, PAPERCLIP_WORK } from './support/agent-work-bridge';
import { click, typeInto } from './support/messenger';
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

const REASON = 'Úloha sa medzitým zmenila a nič sa neodoslalo.';
const BAR = 'Neodoslané rozhodnutie';
const DENIED = 'Paperclip toto spojenie nepovolil.';

const REVIEW: AgentWorkRequest = { kind: 'review', id: 'review-1' };
const PERMISSION: AgentWorkRequest = {
  kind: 'permission',
  id: 'permission-1',
  text: 'spustiť príkaz',
  command: 'ls',
};
const CONFIRMATION: AgentWorkRequest = {
  kind: 'confirmation',
  id: 'confirmation-1',
  text: 'Môžem začať?',
  acceptLabel: null,
  rejectLabel: null,
  rejectNeedsReason: false,
};
const QUESTION: AgentWorkRequest = {
  kind: 'question',
  id: 'question-1',
  text: 'Kam to uložiť?',
  options: [{ id: '0', label: 'Do archívu' }],
  allowsText: false,
  multiple: false,
};

const button = (name: string) => inWork().getByRole('button', { name });
const refusedBar = () => within(inWork().getByRole('region', { name: BAR }));
const isBarShown = () => inWork().queryByRole('region', { name: BAR }) !== null;

const writeAndSend = (): void => {
  typeInto(field(), 'Doplň cenu dopravy.');
  click(sendButton());
};

const refuse = (stub: AgentWorkBridgeStub): void => {
  stub.failure = { code: 'conflict', message: REASON };
};

const moveOn = (stub: AgentWorkBridgeStub): void => {
  act(() => {
    stub.setDetail(paperclipDetail({ state: 'working', requests: [] }));
  });
};

const refusedApproval = async () => {
  const { stub } = workStub(paperclipDetail({ requests: [REVIEW] }), hermesDetail());
  await showWork(stub, PAPERCLIP_WORK);
  refuse(stub);
  click(button('Schváliť'));
  await settled();
  moveOn(stub);
  return stub;
};

describe('a refused decision whose request is gone', () => {
  beforeEach(resetWork);
  afterEach(resetWork);

  it.each([
    ['Schváliť', REVIEW],
    ['Povoliť raz', PERMISSION],
    ['Zamietnuť', PERMISSION],
    ['Prijať návrh', CONFIRMATION],
    ['Odmietnuť návrh', CONFIRMATION],
    ['Odpovedať', QUESTION],
  ])('says that %s was not sent and why until the owner confirms it', async (name, request) => {
    const { stub } = workStub(paperclipDetail({ requests: [request] }));
    await showWork(stub, PAPERCLIP_WORK);
    refuse(stub);
    inWork().queryAllByRole('radio', { name: 'Do archívu' }).forEach(click);
    click(button(name));
    await settled();
    expect(stub.writes.decide).toHaveLength(1);
    moveOn(stub);
    await settled();
    expect(refusedBar().getByRole('alert').textContent).toBe(`${BAR}: ${name}. ${REASON}`);
    click(refusedBar().getByRole('button', { name: 'Rozumiem' }));
    expect(isBarShown()).toBe(false);
    expect(stub.writes.decide).toHaveLength(1);
  });

  it('says it also when the refusal comes after the request disappeared', async () => {
    const { stub } = workStub(paperclipDetail({ requests: [REVIEW] }));
    await showWork(stub, PAPERCLIP_WORK);
    refuse(stub);
    click(button('Schváliť'));
    moveOn(stub);
    await settled();
    expect(refusedBar().getByRole('alert').textContent).toContain(REASON);
  });

  it('is forgotten when the run is left', async () => {
    await refusedApproval();
    expect(isBarShown()).toBe(true);
    openWork(HERMES_WORK);
    await settled();
    openWork(PAPERCLIP_WORK);
    await inWork().findByRole('feed');
    expect(isBarShown()).toBe(false);
  });

  it('stays when the same run is opened once more', async () => {
    await refusedApproval();
    openWork({ ...PAPERCLIP_WORK });
    await settled();
    expect(isBarShown()).toBe(true);
  });

  it.each([
    ['a reply', 'Správa sa neodoslala.', writeAndSend],
    [
      'a return',
      'Správa sa neodoslala.',
      () => {
        click(button('Vrátiť na dopracovanie'));
        writeAndSend();
      },
    ],
    [
      'an approval',
      'Nepodarilo sa odoslať.',
      () => {
        click(button('Schváliť'));
      },
    ],
  ])('says once why the source let nothing through: %s', async (_name, title, send) => {
    const { stub } = workStub(paperclipDetail({ requests: [REVIEW] }));
    await showWork(stub, PAPERCLIP_WORK);
    stub.failure = { code: 'unauthorized', message: DENIED };
    send();
    await settled();
    expect(inWork().getAllByText(new RegExp(DENIED))).toHaveLength(1);
    act(() => {
      stub.publish(PAPERCLIP_WORK, {
        type: 'problem',
        problem: { code: 'signInRequired', message: DENIED },
      });
    });
    expect(inWork().getAllByText(new RegExp(DENIED))).toHaveLength(1);
    expect(inWork().getByText(title)).toBeDefined();
  });

  it('keeps the reason next to the text of a refused return', async () => {
    const { stub } = workStub(paperclipDetail({ requests: [REVIEW] }));
    await showWork(stub, PAPERCLIP_WORK);
    click(button('Vrátiť na dopracovanie'));
    typeInto(field(), 'Doplň cenu dopravy.');
    refuse(stub);
    click(sendButton());
    await settled();
    moveOn(stub);
    await settled();
    expect(stub.writes.decide).toHaveLength(1);
    expect(inWork().getByText(`${REASON} Text ostal tu.`)).toBeDefined();
    expect(field().value).toBe('Doplň cenu dopravy.');
  });
});
