// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { stopLabel } from '../src/features/agent-work/composer/stop-label';
import { PAPERCLIP_WORK } from './support/agent-work-bridge';
import { click, pressIn, typeInto } from './support/messenger';
import {
  conversation,
  field,
  inWork,
  openWork,
  resetWork,
  settled,
  showWork,
} from './support/open-work';
import { press } from './support/render-next';
import {
  actButton,
  CHAT,
  CHAT_RUN,
  chat,
  coffee,
  COFFEE,
  COFFEE_RUN,
  isOpened,
  isReady,
  ROOM,
  room,
  ROOM_RUN,
  showRuns,
} from './support/series-work';
import { workStub } from './support/work-fixture';

const showCoffee = async (input: Parameters<typeof coffee>[0] = {}) => {
  const { agents, stub } = workStub(coffee(input), chat(), room());
  showRuns(agents, [COFFEE_RUN, CHAT_RUN, ROOM_RUN]);
  await showWork(stub, PAPERCLIP_WORK);
  await inWork().findByRole('button', { name: /Ďalšia čakajúca/ });
  return stub;
};

describe('the keyboard in an opened run', () => {
  beforeEach(resetWork);
  afterEach(resetWork);

  it('steps through waiting runs and never lands on a decision', async () => {
    const stub = await showCoffee();
    press('j');
    await isReady(ROOM);
    expect(document.activeElement).toBe(conversation());
    press('j');
    await isReady(CHAT);
    press('k');
    await isReady(ROOM);
    press('k');
    await isReady(COFFEE);
    expect(document.activeElement).toBe(conversation());
    expect(stub.writes.decide).toEqual([]);
  });

  it('moves the focus to the decision and needs a fresh Enter', async () => {
    const stub = await showCoffee();
    press('d');
    const approve = actButton('Schváliť');
    expect(document.activeElement).toBe(approve);
    await settled();
    expect(stub.writes.decide).toEqual([]);
    expect(fireEvent.keyDown(approve, { key: 'Enter', repeat: true })).toBe(false);
    fireEvent.keyDown(approve, { key: 'Enter' });
    fireEvent.click(approve, { detail: 0 });
    await settled();
    expect(stub.writes.decide).toHaveLength(1);
  });

  it('opens the reply and the detail', async () => {
    await showCoffee();
    press('r');
    expect(document.activeElement).toBe(field());
    fireEvent.keyDown(field(), { key: 'j' });
    await settled();
    await isOpened(COFFEE);
    act(() => {
      conversation().focus();
    });
    const isDetailOpen = () => screen.queryByRole('region', { name: 'Detail úlohy' }) !== null;
    const before = isDetailOpen();
    press('i');
    await waitFor(() => {
      expect(isDetailOpen()).toBe(!before);
    });
  });

  it('is described in the help', async () => {
    await showCoffee();
    press('?');
    const help = within(await screen.findByRole('dialog', { name: 'Klávesové skratky' }));
    expect(help.getByText('Ďalšia / predchádzajúca čakajúca úloha agenta')).toBeDefined();
    expect(help.getByText('Prejsť na rozhodnutie agenta')).toBeDefined();
  });
});

describe('an opened document', () => {
  beforeEach(resetWork);
  afterEach(resetWork);

  it('leaves the decision at hand', async () => {
    const stub = await showCoffee();
    stub.documents = { report: { title: 'Správa', markdown: 'Celý **text**.', at: null } };
    click(inWork().getByRole('button', { name: /^Otvoriť celé/ }));
    await screen.findByText('text');
    expect(actButton('Schváliť').closest('[inert]')).toBeNull();
    click(actButton('Vrátiť na dopracovanie'));
    expect(document.activeElement).toBe(field());
    click(actButton('Zrušiť vrátenie'));
    click(actButton('Schváliť'));
    await settled();
    expect(stub.writes.decide).toMatchObject([{ decision: { kind: 'approve' } }]);
  });
});

describe('a remembered run', () => {
  beforeEach(resetWork);
  afterEach(resetWork);

  it('offers no decision before its state is confirmed', async () => {
    const stub = await showCoffee();
    press('j');
    await isReady(ROOM);
    openWork(PAPERCLIP_WORK);
    expect(actButton('Schváliť').hasAttribute('disabled')).toBe(true);
    click(actButton('Schváliť'));
    await waitFor(() => {
      expect(actButton('Schváliť').hasAttribute('disabled')).toBe(false);
    });
    expect(stub.writes.decide).toEqual([]);
  });
});

describe('a message written into a remembered run', () => {
  beforeEach(resetWork);
  afterEach(resetWork);

  it('asks again when the confirmed state gives it another meaning', async () => {
    const stub = await showCoffee({ replyKey: 'first' });
    press('j');
    await isReady(ROOM);
    stub.holdDetails = true;
    openWork(PAPERCLIP_WORK);
    typeInto(field(), 'Doplň cenu dopravy.');
    act(() => {
      stub.setDetail(coffee({ replyKey: 'second', replyNotice: 'Spustí agenta.' }));
    });
    await settled();
    expect(inWork().getByText('Medzitým sa zmenilo, čo správa urobí.')).toBeDefined();
    pressIn(field(), 'Enter');
    await settled();
    expect(stub.writes.reply).toEqual([]);
  });
});

describe('stopping', () => {
  beforeEach(resetWork);
  afterEach(resetWork);

  it.each([
    [0, 'Zastaviť'],
    [1, 'Zastaviť'],
    [2, 'Zastaviť 2 behy'],
    [4, 'Zastaviť 4 behy'],
    [5, 'Zastaviť 5 behov'],
  ])('says how many runs it stops: %i', (runs, label) => {
    expect(stopLabel(runs)).toBe(label);
  });

  it('uses the number the source gives', async () => {
    await showCoffee({ working: true, stopKey: 'runs-1', workingRuns: 2 });
    expect(actButton('Zastaviť 2 behy')).toBeDefined();
  });
});
