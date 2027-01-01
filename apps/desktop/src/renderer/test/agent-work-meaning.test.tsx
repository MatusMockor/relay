// @vitest-environment jsdom
import type { AgentWorkDetail } from '@relay/shared';
import { act, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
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
const NOTICE = 'Odpoveď úlohu znova otvorí a dostane ju Analytik.';

const open = () => paperclipDetail({ replyKey: 'open' });
const closed = () => paperclipDetail({ replyKey: 'closed', replyNotice: NOTICE, state: 'done' });

const show = async (detail: AgentWorkDetail) => {
  const { stub } = workStub(detail, hermesDetail());
  await showWork(stub, PAPERCLIP_WORK);
  return stub;
};

const change = (stub: Awaited<ReturnType<typeof show>>, detail: AgentWorkDetail) => {
  act(() => {
    stub.setDetail(detail);
  });
};

const understood = () => inWork().queryByRole('button', { name: 'Rozumiem' });

describe('what a reply means', () => {
  beforeEach(resetWork);
  afterEach(resetWork);

  it('says what a reply does right above the field and sends what was seen', async () => {
    const stub = await show(closed());
    const notice = inWork().getByText(NOTICE);
    expect(notice.nextElementSibling?.contains(field())).toBe(true);
    typeInto(field(), TEXT);
    pressIn(field(), 'Enter');
    await settled();
    expect(stub.writes.reply).toMatchObject([
      { text: TEXT, sourceKey: 'paperclip-1', replyKey: 'closed' },
    ]);
  });

  it('holds a written text until the new meaning is seen', async () => {
    const stub = await show(open());
    typeInto(field(), TEXT);
    change(stub, closed());
    expect(inWork().getByText(new RegExp(NOTICE)).closest('[role="alert"]')).not.toBeNull();
    expect(sendButton().disabled).toBe(true);
    pressIn(field(), 'Enter');
    await settled();
    expect(stub.writes.reply).toEqual([]);
    expect(field().value).toBe(TEXT);

    click(understood() ?? document.body);
    expect(document.activeElement).toBe(field());
    pressIn(field(), 'Enter');
    await settled();
    expect(stub.writes.reply).toMatchObject([{ text: TEXT, replyKey: 'closed' }]);
  });

  it('notices a change that came while the run was closed', async () => {
    const stub = await show(open());
    typeInto(field(), TEXT);
    openWork(HERMES_WORK);
    await settled();
    stub.setDetail(closed());
    openWork(PAPERCLIP_WORK);
    await settled();
    expect(field().value).toBe(TEXT);
    expect(understood()).not.toBeNull();
    expect(sendButton().disabled).toBe(true);
  });

  it('asks for nothing when no text waits or the meaning stays', async () => {
    const stub = await show(open());
    change(stub, closed());
    expect(understood()).toBeNull();
    typeInto(field(), TEXT);
    change(stub, { ...closed(), updatedAt: '2026-12-29T11:00:00.000Z' });
    expect(understood()).toBeNull();
    expect(sendButton().disabled).toBe(false);
  });

  it('holds the repeat of an unconfirmed reply as well', async () => {
    const stub = await show(open());
    stub.written = { status: 'uncertain', message: 'Spojenie spadlo.' };
    typeInto(field(), TEXT);
    click(sendButton());
    await screen.findByText(/Neisté odoslanie/);
    change(stub, closed());
    click(inWork().getByRole('button', { name: 'Skontrolovať' }));
    await settled();
    expect(inWork().getByRole('button', { name: 'Poslať znova' })).toHaveProperty('disabled', true);
    click(understood() ?? document.body);
    click(inWork().getByRole('button', { name: 'Poslať znova' }));
    await settled();
    expect(stub.writes.reply.map(({ replyKey }) => replyKey)).toEqual(['open', 'closed']);
    expect(new Set(stub.writes.reply.map(({ requestKey }) => requestKey)).size).toBe(1);
  });
});
