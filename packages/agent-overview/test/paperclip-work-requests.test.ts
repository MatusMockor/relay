import { randomUUID } from 'node:crypto';
import type { AgentWorkDecision } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BoardIssue } from './support/paperclip-board/board-types';
import { PaperclipWorkWorld, refOf } from './support/paperclip-work-world';

let world: PaperclipWorkWorld;
let issue: BoardIssue;

const CONFIRMATION = {
  prompt: 'Objednať druhého dodávateľa?',
  detailsMarkdown: 'Cena je **120 eur**.',
  acceptLabel: 'Objednať',
  rejectLabel: 'Neobjednať',
  rejectRequiresReason: true,
};

const TOOL = {
  toolDisplayName: 'Odoslať objednávku',
  appDisplayName: 'Obchod',
  risk: 'destructive',
  previewMarkdown: 'objednávka 7',
  argumentsSummaryJson: '{"total":120}',
  expiresAt: '2027-03-15T12:00:00.000Z',
};

const question = (patch = {}) => ({
  id: 'q1',
  prompt: 'Ktorú farbu?',
  selectionMode: 'single',
  options: [
    { id: 'red', label: 'Červená' },
    { id: 'blue', label: 'Modrá' },
  ],
  ...patch,
});

const decide = (
  requestId: string,
  decision: AgentWorkDecision,
  requestKey: string = randomUUID(),
) => world.source.decide({ ref: refOf(issue), requestId, decision, requestKey }, world.signal);

beforeEach(async () => {
  world = await PaperclipWorkWorld.open();
  issue = world.board.addIssue();
});

afterEach(async () => {
  await world.close();
});

describe('requests of Paperclip agents', () => {
  it('shows and accepts a confirmation', async () => {
    const interaction = world.board.addInteraction(issue.id, 'request_confirmation', CONFIRMATION);
    const { requests, state } = await world.detail(issue);
    expect(state).toBe('needsMe');
    expect(requests).toEqual([
      {
        kind: 'confirmation',
        id: `interaction:${interaction.id}`,
        text: 'Objednať druhého dodávateľa?\n\nCena je **120 eur**.',
        acceptLabel: 'Objednať',
        rejectLabel: 'Neobjednať',
        rejectNeedsReason: true,
      },
    ]);
    await decide(`interaction:${interaction.id}`, { kind: 'accept' });
    expect(interaction).toMatchObject({ status: 'accepted', result: {} });
  });

  it('asks for the reason before it rejects', async () => {
    const interaction = world.board.addInteraction(issue.id, 'request_confirmation', CONFIRMATION);
    const id = `interaction:${interaction.id}`;
    await expect(decide(id, { kind: 'reject' })).rejects.toMatchObject({ reason: 'refused' });
    expect(world.writes).toEqual([]);
    await decide(id, { kind: 'reject', reason: 'Je to drahé.' });
    expect(interaction).toMatchObject({ status: 'rejected', result: { reason: 'Je to drahé.' } });
  });

  it('allows a tool once and never remembers it', async () => {
    const interaction = world.board.addInteraction(issue.id, 'request_confirmation', {
      prompt: 'Povoliť nástroj?',
      detailsMarkdown: 'Objednávka sa nedá stiahnuť späť.',
      toolAction: TOOL,
    });
    const [request] = (await world.detail(issue)).requests;
    expect(request).toMatchObject({
      kind: 'permission',
      command: 'objednávka 7\n\n{"total":120}',
      text: expect.stringMatching(
        /^Povoliť nástroj\?\n\nObjednávka sa nedá stiahnuť späť\.\n\nNástroj: Odoslať objednávku \(Obchod\)\n\nMôže údaje nenávratne zmeniť alebo zmazať\.\n\nŽiadosť platí do 15\..*2027/,
      ) as string,
    });
    await decide(`interaction:${interaction.id}`, { kind: 'allowOnce' });
    expect(interaction.status).toBe('accepted');
    expect(interaction.result).toEqual({});
  });

  it.each([
    [question(), { optionIds: ['blue'] }, { optionIds: ['blue'] }],
    [
      question({ allowOther: true }),
      { optionIds: [], text: 'Zelená' },
      { optionIds: [], otherText: 'Zelená' },
    ],
    [
      question({ options: [{ id: 'own', label: 'Vlastná', freeText: true }] }),
      { optionIds: [], text: 'Zelená' },
      { optionIds: ['own'], otherText: 'Zelená' },
    ],
    [
      question({ selectionMode: 'multi' }),
      { optionIds: ['red', 'blue'] },
      { optionIds: ['red', 'blue'] },
    ],
  ])('answers a question %#', async (asked, answer, sent) => {
    const interaction = world.board.addInteraction(issue.id, 'ask_user_questions', {
      questions: [asked],
    });
    await decide(`interaction:${interaction.id}`, { kind: 'answer', ...answer });
    expect(interaction).toMatchObject({
      status: 'answered',
      result: { answers: [{ questionId: 'q1', ...sent }] },
    });
  });

  it.each([
    ['single', false],
    ['multi', true],
  ])('says whether a %s question takes more options', async (selectionMode, multiple) => {
    world.board.addInteraction(issue.id, 'ask_user_questions', {
      questions: [question({ selectionMode })],
    });
    expect((await world.detail(issue)).requests).toMatchObject([
      { kind: 'question', text: 'Ktorú farbu?', multiple },
    ]);
  });

  it('shows what the options of a question mean', async () => {
    const options = [
      { id: 'red', label: 'Červená', description: 'Je skladom.' },
      { id: 'blue', label: 'Modrá' },
    ];
    world.board.addInteraction(issue.id, 'ask_user_questions', {
      questions: [question({ options })],
    });
    expect((await world.detail(issue)).requests).toMatchObject([
      { kind: 'question', text: 'Ktorú farbu?\n\n- Červená: Je skladom.' },
    ]);
  });

  it('shows everything an approval sets off', async () => {
    world.board.addApproval(issue.id, {
      payload: {
        title: 'Kúpiť licenciu',
        recommendedAction: 'Kúpiť ročnú.',
        nextActionOnApproval: 'Agent ju hneď zaplatí.',
        risks: ['Nedá sa vrátiť.'],
        proposedComment: 'Kupujem.',
      },
    });
    expect((await world.detail(issue)).requests).toMatchObject([
      {
        text: [
          'Kúpiť licenciu',
          'Odporúčanie: Kúpiť ročnú.',
          'Po schválení: Agent ju hneď zaplatí.',
          'Riziká:\n- Nedá sa vrátiť.',
          'Navrhovaný komentár: Kupujem.',
        ].join('\n\n'),
      },
    ]);
  });

  it.each([
    [{ optionIds: [] }, 'Vyber odpoveď.'],
    [{ optionIds: ['red', 'blue'] }, 'Vyber len jednu možnosť.'],
    [{ optionIds: [], text: 'Zelená' }, 'Na túto otázku sa dá odpovedať len výberom z možností.'],
  ])('refuses an answer the question does not take %#', async (answer, message) => {
    const interaction = world.board.addInteraction(issue.id, 'ask_user_questions', {
      questions: [question()],
    });
    const answering = decide(`interaction:${interaction.id}`, { kind: 'answer', ...answer });
    await expect(answering).rejects.toMatchObject({ message });
    expect(world.writes).toEqual([]);
  });

  it.each([
    ['suggest_tasks', { tasks: [] }],
    ['ask_user_questions', { questions: [question(), question({ id: 'q2' })] }],
    ['request_confirmation', { ...CONFIRMATION, secretProposal: { proposalId: 'x' } }],
    ['request_confirmation', { ...CONFIRMATION, toolAction: TOOL }],
    ['request_confirmation', { prompt: 'Povoliť?', toolAction: { ...TOOL, risk: 'unknown' } }],
    ['something_new', {}],
  ])('sends %s to Paperclip itself', async (kind, payload) => {
    const interaction = world.board.addInteraction(issue.id, kind, payload);
    const { requests } = await world.detail(issue);
    expect(requests).toMatchObject([
      { kind: 'elsewhere', text: expect.stringContaining('Toto vyrieš v Paperclipe.') as string },
    ]);
    const deciding = decide(`interaction:${interaction.id}`, { kind: 'accept' });
    await expect(deciding).rejects.toMatchObject({ reason: 'unsupported' });
    expect(world.writes).toEqual([]);
  });

  it('says that a request was resolved meanwhile', async () => {
    const interaction = world.board.addInteraction(issue.id, 'request_confirmation', CONFIRMATION);
    interaction.status = 'accepted';
    const deciding = decide(`interaction:${interaction.id}`, { kind: 'accept' });
    await expect(deciding).rejects.toMatchObject({ reason: 'changed' });
  });

  it('confirms a lost decision by its outcome', async () => {
    const interaction = world.board.addInteraction(issue.id, 'request_confirmation', CONFIRMATION);
    world.stub.tasks.loseNext({ method: 'POST', path: /accept$/, isProcessed: true });
    expect(await decide(`interaction:${interaction.id}`, { kind: 'accept' })).toMatchObject({
      status: 'done',
    });
    expect(world.writes).toHaveLength(1);
  });

  it('never takes the answer of someone else for a lost one', async () => {
    const asked = { questions: [question()] };
    const mine = world.board.addInteraction(issue.id, 'ask_user_questions', asked);
    const theirs = world.board.addInteraction(issue.id, 'ask_user_questions', asked);
    const answer = { kind: 'answer' as const, optionIds: ['blue'] };
    const call = { method: 'POST', path: /respond$/ };
    world.stub.tasks.loseNext({ ...call, isProcessed: true });
    expect(await decide(`interaction:${mine.id}`, answer)).toMatchObject({ status: 'done' });
    world.stub.tasks.loseNext({
      ...call,
      isProcessed: false,
      meanwhile: () => {
        theirs.status = 'answered';
        theirs.result = { answers: [{ questionId: 'q1', optionIds: ['red'] }] };
      },
    });
    expect(await decide(`interaction:${theirs.id}`, answer)).toMatchObject({
      status: 'uncertain',
    });
  });

  it('decides an approval and leaves unknown ones to Paperclip', async () => {
    const approval = world.board.addApproval(issue.id);
    world.board.addApproval(issue.id, { type: 'hire_agent', payload: { name: 'Sam' } });
    const { requests } = await world.detail(issue);
    expect(requests).toMatchObject([
      { kind: 'confirmation', text: 'Kúpiť licenciu\n\nStojí 20 eur mesačne.' },
      { kind: 'elsewhere' },
    ]);
    await decide(requests[0]?.id ?? '', { kind: 'reject', reason: 'Teraz nie.' });
    expect(approval).toMatchObject({ status: 'rejected', decisionNote: 'Teraz nie.' });
  });

  it('does not approve an approval that was rewritten', async () => {
    const approval = world.board.addApproval(issue.id);
    const requestId = await world.request(issue, 'confirmation');
    approval.updatedAt = world.board.now();
    await expect(decide(requestId, { kind: 'accept' })).rejects.toMatchObject({
      reason: 'changed',
    });
    expect(approval.status).toBe('pending');
  });
});
