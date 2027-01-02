// @vitest-environment jsdom
import type { AgentWorkRequest } from '@relay/shared';
import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type AgentWorkBridgeStub, HERMES_WORK, PAPERCLIP_WORK } from './support/agent-work-bridge';
import { hold, releaseOn } from './support/hold';
import { click, pressIn, typeInto } from './support/messenger';
import { field, inWork, resetWork, sendButton, settled, showWork } from './support/open-work';
import { press } from './support/render-next';
import { afterSettling } from './support/series-work';
import { hermesDetail, paperclipDetail, workStub } from './support/work-fixture';

const MESSAGE = 'Pošli aj kontakt na predajcu.';
const REASON = 'Chýba cena dopravy.';
const button = (name: string) => inWork().getByRole('button', { name });
const written = ({ writes }: AgentWorkBridgeStub) => [
  ...writes.reply,
  ...writes.decide,
  ...writes.stop,
  ...writes.retry,
];
const permission = (command: string): AgentWorkRequest => ({
  kind: 'permission',
  id: 'permission-1',
  text: 'spustiť príkaz',
  command,
});

describe('a press held while its button got another meaning', () => {
  beforeEach(resetWork);
  afterEach(resetWork);

  it('never stops a run that started meanwhile', async () => {
    const { stub } = workStub(hermesDetail({ working: true, stopKey: 'run-1' }));
    await showWork(stub, HERMES_WORK);
    hold(button('Zastaviť'));
    act(() => {
      stub.setDetail(hermesDetail({ working: true, stopKey: 'run-2' }));
    });
    releaseOn(button('Zastaviť'));
    await settled();
    expect(written(stub)).toEqual([]);

    hold(button('Zastaviť'));
    releaseOn(button('Zastaviť'));
    await settled();
    expect(stub.writes.stop).toMatchObject([{ stopKey: 'run-2' }]);
  });

  it('never sends the message that came back after a return', async () => {
    const { stub } = workStub(paperclipDetail());
    await showWork(stub, PAPERCLIP_WORK);
    typeInto(field(), MESSAGE);
    fireEvent.change(inWork().getByTestId('work-files'), {
      target: { files: [new File(['abc'], 'cennik.pdf', { type: 'application/pdf' })] },
    });
    await settled();
    click(button('Vrátiť na dopracovanie'));
    typeInto(field(), REASON);
    hold(button('Vrátiť'));
    press('r');
    pressIn(field(), 'Escape');
    expect(field().value).toBe(MESSAGE);
    releaseOn(sendButton());
    await settled();
    expect(written(stub)).toEqual([]);
    expect(field().value).toBe(MESSAGE);

    hold(sendButton());
    releaseOn(sendButton());
    await settled();
    expect(stub.writes.reply).toMatchObject([{ text: MESSAGE }]);
  });

  it('never allows another command under the same request', async () => {
    const { stub } = workStub(hermesDetail({ requests: [permission('ls')] }));
    await showWork(stub, HERMES_WORK);
    hold(button('Povoliť raz'));
    act(() => {
      stub.setDetail(hermesDetail({ requests: [permission('rm -r zaloha')] }));
    });
    releaseOn(button('Povoliť raz'));
    await settled();
    expect(written(stub)).toEqual([]);
  });

  it('never confirms a meaning that changed once more', async () => {
    const { stub } = workStub(paperclipDetail({ replyKey: 'first' }));
    await showWork(stub, PAPERCLIP_WORK);
    typeInto(field(), MESSAGE);
    act(() => {
      stub.setDetail(paperclipDetail({ replyKey: 'second', replyNotice: 'Spustí agenta.' }));
    });
    hold(button('Rozumiem'));
    act(() => {
      stub.setDetail(paperclipDetail({ replyKey: 'third', replyNotice: 'Otvorí úlohu.' }));
    });
    releaseOn(button('Rozumiem'));
    await settled();
    expect(button('Rozumiem')).toBeDefined();
    expect(sendButton().disabled).toBe(true);
  });

  it('never tries another failed run again', async () => {
    const failed = (key: string) =>
      paperclipDetail({
        state: 'failed',
        requests: [],
        retry: { key, label: 'Skúsiť znova' },
      });
    const { stub } = workStub(failed('run-1'));
    await showWork(stub, PAPERCLIP_WORK);
    hold(button('Skúsiť znova'));
    act(() => {
      stub.setDetail(failed('run-2'));
    });
    releaseOn(button('Skúsiť znova'));
    await settled();
    expect(written(stub)).toEqual([]);
  });

  it('never starts an agent of another server', async () => {
    const { stub } = workStub(paperclipDetail());
    await showWork(stub, PAPERCLIP_WORK);
    const resume = () => screen.getByRole('button', { name: 'Spustiť' });
    hold(resume());
    act(() => {
      stub.setDetail(paperclipDetail({ sourceKey: 'paperclip-2' }));
    });
    releaseOn(resume());
    await settled();
    expect(stub.writes.resumeAgent).toEqual([]);

    hold(resume());
    releaseOn(resume());
    await settled();
    expect(stub.writes.resumeAgent).toMatchObject([{ sourceKey: 'paperclip-2' }]);
  });

  it('never repeats a decision the owner has just given up', async () => {
    const { stub } = workStub(hermesDetail({ requests: [permission('ls')] }));
    await showWork(stub, HERMES_WORK);
    stub.written = { status: 'uncertain', message: 'Spojenie spadlo.' };
    click(button('Povoliť raz'));
    await settled();
    hold(button('Skontrolovať'));
    click(button('Rozhodnúť nanovo'));
    releaseOn(button('Povoliť raz'));
    await afterSettling();
    expect(stub.writes.decide).toHaveLength(1);
  });
});

describe('a message written before the state was confirmed', () => {
  beforeEach(resetWork);
  afterEach(resetWork);

  it('keeps the meaning it was written for', async () => {
    const { stub } = workStub(paperclipDetail({ replyKey: 'first' }));
    await showWork(stub, PAPERCLIP_WORK);
    act(() => {
      stub.publish(PAPERCLIP_WORK, {
        type: 'problem',
        problem: { code: 'offline', message: 'Paperclip neodpovedá.' },
      });
    });
    typeInto(field(), MESSAGE);
    act(() => {
      stub.setDetail(paperclipDetail({ replyKey: 'second', replyNotice: 'Spustí agenta.' }));
    });
    expect(inWork().getByText('Medzitým sa zmenilo, čo správa urobí.')).toBeDefined();
    pressIn(field(), 'Enter');
    await settled();
    expect(written(stub)).toEqual([]);
  });
});
