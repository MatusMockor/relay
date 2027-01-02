// @vitest-environment jsdom
import type { AgentWorkRequest } from '@relay/shared';
import { within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PAPERCLIP_WORK } from './support/agent-work-bridge';
import { click, typeInto } from './support/messenger';
import { field, inWork, resetWork, sendButton, settled, showWork } from './support/open-work';
import { paperclipDetail, workStub } from './support/work-fixture';

const bar = (name: string) => within(inWork().getByRole('region', { name }));

const showPaperclip = async (...requests: readonly AgentWorkRequest[]) => {
  const { stub } = workStub(paperclipDetail({ requests: [...requests] }));
  await showWork(stub, PAPERCLIP_WORK);
  return stub;
};

describe('a question of an agent', () => {
  beforeEach(resetWork);
  afterEach(resetWork);

  it('tells apart choices that differ only in spaces', async () => {
    const labels = ['a b', 'a  b', 'a\tb', 'a b '];
    await showPaperclip({
      kind: 'question',
      id: 'question-1',
      text: 'Ktorý názov?',
      options: labels.map((label, index) => ({ id: String(index), label })),
      allowsText: true,
      multiple: true,
    });
    const shown = bar('Otázka')
      .getAllByRole('checkbox')
      .map((box) => box.closest('label')?.textContent);
    expect(shown).toEqual(['a b', 'a⟨medzery: 2⟩b', 'a⟨tab⟩b', 'a b⟨medzery: 1⟩']);
    click(bar('Otázka').getByRole('checkbox', { name: 'a⟨tab⟩b' }));
    click(bar('Otázka').getByRole('button', { name: 'Dopísať odpoveď' }));
    expect(inWork().getByText('Vybrané: „a⟨tab⟩b“')).toBeDefined();
  });

  it('answers a question with a choice or with an own text', async () => {
    const question: AgentWorkRequest = {
      kind: 'question',
      id: 'question-1',
      text: 'Koho osloviť ako **prvého**?',
      options: [
        { id: 'local', label: 'Miestna pražiareň' },
        { id: 'stock', label: 'Veľkosklad' },
      ],
      allowsText: true,
      multiple: false,
    };
    const stub = await showPaperclip(question, { ...question, id: 'question-2', options: [] });
    const [first, second] = inWork().getAllByRole('region', { name: 'Otázka' });
    expect(first).toBeDefined();
    expect(second).toBeDefined();
    const choices = within(first ?? document.body);
    expect(choices.getAllByRole('button').map(({ textContent }) => textContent)).toEqual([
      'Vlastná odpoveď',
      'Odpovedať',
    ]);
    expect(choices.getByRole('button', { name: 'Odpovedať' })).toHaveProperty('disabled', true);
    click(choices.getByRole('radio', { name: 'Miestna pražiareň' }));
    click(choices.getByRole('radio', { name: 'Veľkosklad' }));
    expect(stub.writes.decide).toEqual([]);
    click(choices.getByRole('button', { name: 'Odpovedať' }));
    click(within(second ?? document.body).getByRole('button', { name: 'Odpovedať' }));
    typeInto(field(), 'Oslov oboch.');
    click(sendButton());
    await settled();
    expect(stub.writes.decide).toMatchObject([
      { requestId: 'question-1', decision: { kind: 'answer', optionIds: ['stock'] } },
      {
        requestId: 'question-2',
        decision: { kind: 'answer', optionIds: [], text: 'Oslov oboch.' },
      },
    ]);
  });

  const MANY: AgentWorkRequest = {
    kind: 'question',
    id: 'question-3',
    text: 'Ktoré vzorky objednať?',
    options: [
      { id: 'dark', label: 'Tmavá' },
      { id: 'light', label: 'Svetlá' },
      { id: 'decaf', label: 'Bez kofeínu' },
    ],
    allowsText: true,
    multiple: true,
  };

  it('sends all ticked answers of a question at once', async () => {
    const stub = await showPaperclip(MANY);
    const answer = () => bar('Otázka').getByRole('button', { name: 'Odpovedať' });
    expect(answer()).toHaveProperty('disabled', true);
    click(bar('Otázka').getByRole('checkbox', { name: 'Bez kofeínu' }));
    click(bar('Otázka').getByRole('checkbox', { name: 'Svetlá' }));
    click(bar('Otázka').getByRole('checkbox', { name: 'Tmavá' }));
    click(bar('Otázka').getByRole('checkbox', { name: 'Svetlá' }));
    expect(stub.writes.decide).toEqual([]);
    click(answer());
    await settled();
    expect(stub.writes.decide).toMatchObject([
      { decision: { kind: 'answer', optionIds: ['dark', 'decaf'] } },
    ]);
  });

  it('adds an own text to the ticked answers', async () => {
    const stub = await showPaperclip(MANY);
    click(bar('Otázka').getByRole('checkbox', { name: 'Tmavá' }));
    click(bar('Otázka').getByRole('button', { name: 'Dopísať odpoveď' }));
    expect(inWork().getByText('Vybrané: „Tmavá“')).toBeDefined();
    click(bar('Otázka').getByRole('checkbox', { name: 'Svetlá' }));
    expect(inWork().getByText('Vybrané: „Tmavá“, „Svetlá“')).toBeDefined();
    expect(
      bar('Otázka')
        .getAllByRole('button')
        .map(({ textContent }) => textContent),
    ).toEqual(['Zrušiť odpoveď']);
    typeInto(field(), 'Po dve balenia.');
    click(sendButton());
    await settled();
    expect(stub.writes.decide).toMatchObject([
      {
        decision: { kind: 'answer', optionIds: ['dark', 'light'], text: 'Po dve balenia.' },
      },
    ]);
  });
});
