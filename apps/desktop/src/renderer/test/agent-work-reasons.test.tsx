// @vitest-environment jsdom
import type { AgentWorkRequest } from '@relay/shared';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  reloadWorkComposers,
  workComposerOf,
} from '../src/features/agent-work/composer/work-composer-store';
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
import { afterSettling } from './support/series-work';
import { hermesDetail, paperclipDetail, workStub } from './support/work-fixture';

const MESSAGE = 'Pošli aj kontakt na predajcu.';
const REASON = 'Chýba cena dopravy.';
const CONFIRMATION: AgentWorkRequest = {
  kind: 'confirmation',
  id: 'plan-1',
  text: 'Spustiť plán?',
  acceptLabel: 'Áno, spusti',
  rejectLabel: null,
  rejectNeedsReason: true,
};
const QUESTION: AgentWorkRequest = {
  kind: 'question',
  id: 'question-1',
  text: 'Kam to uložiť?',
  options: [{ id: '0', label: 'Do archívu' }],
  allowsText: true,
  multiple: false,
};

const button = (name: string) => inWork().getByRole('button', { name });
const names = (region: string) =>
  within(inWork().getByRole('region', { name: region }))
    .getAllByRole('button')
    .map(({ textContent }) => textContent);
const fileNames = () =>
  within(inWork().getByRole('list', { name: 'Prílohy' }))
    .getAllByRole('listitem')
    .map(({ textContent }) => textContent);

const withMessage = async (...requests: readonly AgentWorkRequest[]) => {
  const { stub } = workStub(paperclipDetail({ requests: [...requests] }), hermesDetail());
  await showWork(stub, PAPERCLIP_WORK);
  typeInto(field(), MESSAGE);
  fireEvent.change(inWork().getByTestId('work-files'), {
    target: { files: [new File(['abc'], 'cennik.pdf', { type: 'application/pdf' })] },
  });
  await settled();
  return stub;
};

const REVIEW: AgentWorkRequest = { kind: 'review', id: 'review-1' };
const WAYS = [
  ['Vrátiť na dopracovanie', 'Zrušiť vrátenie', REVIEW, { kind: 'return', note: REASON }],
  ['Odmietnuť návrh', 'Zrušiť odmietnutie', CONFIRMATION, { kind: 'reject', reason: REASON }],
  ['Vlastná odpoveď', 'Zrušiť odpoveď', QUESTION, { kind: 'answer', optionIds: [], text: REASON }],
] as const;

describe('a reason is not the ordinary message', () => {
  beforeEach(resetWork);
  afterEach(resetWork);

  it.each(WAYS)('puts the message aside for "%s" and returns it after %s', async (...way) => {
    const [begin, cancel, request] = way;
    const stub = await withMessage(request);
    click(button(begin));
    expect(field().value).toBe('');
    expect(inWork().queryByRole('list', { name: 'Prílohy' })).toBeNull();
    typeInto(field(), REASON);
    click(button(cancel));
    expect(field().value).toBe(MESSAGE);
    expect(fileNames()).toEqual([expect.stringContaining('cennik.pdf')]);
    click(button(begin));
    expect(field().value).toBe(REASON);
    expect([...stub.writes.decide, ...stub.writes.reply]).toEqual([]);
  });

  it.each(WAYS)('sends only the reason for "%s" and returns the message', async (...way) => {
    const [begin, , request, decision] = way;
    const stub = await withMessage(request);
    click(button(begin));
    typeInto(field(), REASON);
    pressIn(field(), 'Enter');
    await settled();
    expect(stub.writes.decide).toMatchObject([{ decision }]);
    expect(stub.writes.reply).toEqual([]);
    expect(field().value).toBe(MESSAGE);
    expect(fileNames()).toEqual([expect.stringContaining('cennik.pdf')]);
    expect(document.activeElement).not.toBe(field());
  });

  it('says what is being written and offers no approval meanwhile', async () => {
    await withMessage(REVIEW);
    click(button('Vrátiť na dopracovanie'));
    expect(inWork().getByText('Vraciaš úlohu')).toBeDefined();
    expect(names('Kontrola úlohy')).toEqual(['Zrušiť vrátenie']);
    expect(sendButton().textContent).toBe('Vrátiť');
  });

  it('keeps the message, the names of its files and the reason over a restart', async () => {
    await withMessage(REVIEW);
    click(button('Vrátiť na dopracovanie'));
    typeInto(field(), REASON);
    act(reloadWorkComposers);
    expect(field().value).toBe(REASON);
    expect(inWork().getByText('Vraciaš úlohu')).toBeDefined();
    click(button('Zrušiť vrátenie'));
    expect(field().value).toBe(MESSAGE);
    expect(inWork().getByText(/Prílohy sa po reštarte nezachovali.*cennik\.pdf/)).toBeDefined();
    act(reloadWorkComposers);
    click(button('Vrátiť na dopracovanie'));
    expect(field().value).toBe(REASON);
  });

  it('keeps both with their own run', async () => {
    await withMessage(REVIEW);
    click(button('Vrátiť na dopracovanie'));
    typeInto(field(), REASON);
    openWork(HERMES_WORK);
    await screen.findByText('Tri úlohy by som riešil ako prvé:');
    expect(field().value).toBe('');
    openWork(PAPERCLIP_WORK);
    await inWork().findByText('Vraciaš úlohu');
    expect(field().value).toBe(REASON);
    expect(workComposerOf(PAPERCLIP_WORK).aside?.text).toBe(MESSAGE);
  });

  it('keeps the reason and says why once when the source refuses it', async () => {
    const stub = await withMessage(REVIEW);
    stub.failure = { code: 'conflict', message: 'Paperclip to odmietol.' };
    click(button('Vrátiť na dopracovanie'));
    typeInto(field(), REASON);
    click(sendButton());
    await settled();
    expect(inWork().getAllByText(/Paperclip to odmietol\./)).toHaveLength(1);
    expect(field().value).toBe(REASON);
    click(button('Zrušiť vrátenie'));
    expect(field().value).toBe(MESSAGE);
  });

  it('keeps the message aside while the return is uncertain', async () => {
    const stub = await withMessage(REVIEW);
    stub.written = { status: 'uncertain', message: 'Spojenie spadlo.' };
    click(button('Vrátiť na dopracovanie'));
    typeInto(field(), REASON);
    click(sendButton());
    await settled();
    expect(field().value).toBe(REASON);
    expect(stub.writes.decide).toHaveLength(1);
    expect(workComposerOf(PAPERCLIP_WORK).aside?.text).toBe(MESSAGE);
  });
});

describe('an own answer to a question that is gone', () => {
  beforeEach(resetWork);
  afterEach(resetWork);

  const expired = async (...requests: readonly AgentWorkRequest[]) => {
    const stub = await withMessage(QUESTION);
    click(button('Vlastná odpoveď'));
    typeInto(field(), REASON);
    const show = () => {
      act(() => {
        stub.setDetail(paperclipDetail({ requests: [...requests] }));
      });
    };
    show();
    return { stub, show };
  };

  it('stays after Escape until the owner keeps it as a message', async () => {
    const { stub, show } = await expired();
    pressIn(field(), 'Escape');
    show();
    act(reloadWorkComposers);
    expect(field().value).toBe(REASON);
    click(button('Nechať ako správu'));
    expect(field().value).toBe(`${MESSAGE}\n\n${REASON}`);
    expect([...stub.writes.decide, ...stub.writes.reply]).toEqual([]);
  });

  it('stays after Escape until the owner drops it', async () => {
    await expired();
    pressIn(field(), 'Escape');
    click(button('Zahodiť'));
    expect(field().value).toBe(MESSAGE);
  });

  it('is not pushed away by a reason for another request', async () => {
    const { show } = await expired(REVIEW);
    await afterSettling();
    click(button('Vrátiť na dopracovanie'));
    show();
    expect(field().value).toBe(REASON);
    expect(document.activeElement).toBe(field());
    click(button('Zahodiť'));
    click(button('Vrátiť na dopracovanie'));
    expect(field().value).toBe('');
    expect(inWork().getByText('Vraciaš úlohu')).toBeDefined();
  });
});
