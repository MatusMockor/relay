import { randomUUID } from 'node:crypto';
import type { AgentWorkDecision, AgentWorkRequest } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { AgentWorkDecisionOf } from '../src/work/agent-work-source';
import type { BoardIssue } from './support/paperclip-board/board-types';
import { ME } from './support/paperclip-board/paperclip-board';
import { PaperclipWorkWorld, refOf } from './support/paperclip-work-world';

type Input = AgentWorkDecisionOf<'paperclip'>;

const REASON = 'Je to drahé.';
const FOREIGN = 'Objednal som to inde.';
const MINE = { status: 'in_review', assigneeAgentId: null, assigneeUserId: ME };
const CHANGED = {
  reason: 'changed',
  message: 'Úloha sa medzitým zmenila a nič sa neodoslalo. Pozri si ju znova.',
};

let world: PaperclipWorkWorld;

beforeEach(async () => {
  world = await PaperclipWorkWorld.open();
});

afterEach(async () => {
  await world.close();
});

const inputOf = async (
  issue: BoardIssue,
  kind: AgentWorkRequest['kind'],
  decision: AgentWorkDecision,
): Promise<Input> => ({
  ref: refOf(issue),
  requestId: await world.request(issue, kind),
  decision,
  requestKey: randomUUID(),
});

const repeatAfterRestart = (input: Input) =>
  world.restarted().decide({ ...input, repeated: true }, world.signal);

const loseDelivered = async (input: Input, write: RegExp, check: RegExp) => {
  world.stub.tasks.loseNext({
    method: write.source.includes('issues') ? 'PATCH' : 'POST',
    path: write,
    isProcessed: true,
    meanwhile: () => {
      world.stub.tasks.loseNext({ method: 'GET', path: check, isProcessed: false });
    },
  });
  expect(await world.source.decide(input, world.signal)).toMatchObject({ status: 'uncertain' });
};

const loseUndelivered = async (input: Input, write: RegExp, meanwhile: () => void) => {
  world.stub.tasks.loseNext({
    method: write.source.includes('issues') ? 'PATCH' : 'POST',
    path: write,
    isProcessed: false,
    meanwhile,
  });
  expect(await world.source.decide(input, world.signal)).toMatchObject({ status: 'uncertain' });
};

const askInteraction = (issue: BoardIssue) => {
  const interaction = world.board.addInteraction(issue.id, 'request_confirmation', {
    prompt: 'Objednať druhého dodávateľa?',
  });
  return {
    check: /interactions$/,
    stored: () => interaction,
    rejected: (reason: string | null) => ({ status: 'rejected', result: { reason } }),
    rejectForeign: (reason: string | null) => {
      interaction.status = 'rejected';
      interaction.result = { version: 1, outcome: 'rejected', reason };
    },
  };
};

const askApproval = (issue: BoardIssue) => {
  const approval = world.board.addApproval(issue.id);
  return {
    check: /approvals$/,
    stored: () => approval,
    rejected: (decisionNote: string | null) => ({ status: 'rejected', decisionNote }),
    rejectForeign: (decisionNote: string | null) => {
      Object.assign(approval, { status: 'rejected', decisionNote, updatedAt: world.board.now() });
    },
  };
};

describe.each([
  ['a confirmation', askInteraction],
  ['an approval', askApproval],
])('repeating an unconfirmed rejection of %s', (_name, ask) => {
  it.each([
    [REASON, REASON],
    [`  ${REASON}\n`, REASON],
    ['   ', null],
    [undefined, null],
  ])('recognises my own rejection with the reason %j', async (reason, stored) => {
    const issue = world.board.addIssue();
    const asked = ask(issue);
    const input = await inputOf(issue, 'confirmation', { kind: 'reject', reason });
    await loseDelivered(input, /reject$/, asked.check);
    expect(await repeatAfterRestart(input)).toEqual({ status: 'done', value: null });
    expect(asked.stored()).toMatchObject(asked.rejected(stored));
    expect(world.writes).toHaveLength(1);
  });

  it.each([
    [REASON, FOREIGN],
    [REASON, null],
    [undefined, FOREIGN],
  ])('never takes a foreign rejection for mine: %j against %j', async (reason, foreign) => {
    const issue = world.board.addIssue();
    const asked = ask(issue);
    const input = await inputOf(issue, 'confirmation', { kind: 'reject', reason });
    await loseUndelivered(input, /reject$/, () => {
      asked.rejectForeign(foreign);
    });
    await expect(repeatAfterRestart(input)).rejects.toMatchObject(CHANGED);
    expect(asked.stored()).toMatchObject(asked.rejected(foreign));
    expect(world.stub.tasks.bodies).toEqual([]);
  });

  it('sends a rejection that never arrived once', async () => {
    const issue = world.board.addIssue();
    const asked = ask(issue);
    const input = await inputOf(issue, 'confirmation', { kind: 'reject', reason: REASON });
    await loseUndelivered(input, /reject$/, () => undefined);
    expect(await repeatAfterRestart(input)).toMatchObject({ status: 'done' });
    expect(asked.stored()).toMatchObject(asked.rejected(REASON));
    expect(world.stub.tasks.bodies).toHaveLength(1);
  });
});

describe('repeating other unconfirmed decisions', () => {
  it('recognises the note of an approval whose line breaks Paperclip rewrote', async () => {
    const issue = world.board.addIssue();
    const approval = world.board.addApproval(issue.id);
    const reason = 'Je to drahé.\\nPozri C:\\reporty\\r\\nDíky.';
    const input = await inputOf(issue, 'confirmation', { kind: 'reject', reason });
    await loseDelivered(input, /reject$/, /approvals$/);
    expect(approval.decisionNote).toBe('Je to drahé.\nPozri C:\neporty\nDíky.');
    expect(await repeatAfterRestart(input)).toMatchObject({ status: 'done' });
    expect(world.writes).toHaveLength(1);
  });

  it('takes a denied tool for denied whoever denied it', async () => {
    const issue = world.board.addIssue();
    const interaction = world.board.addInteraction(issue.id, 'request_confirmation', {
      prompt: 'Povoliť nástroj?',
      toolAction: {
        toolDisplayName: 'Odoslať objednávku',
        risk: 'write',
        previewMarkdown: 'objednávka 7',
        argumentsSummaryJson: '{}',
        expiresAt: '2027-03-15T12:00:00.000Z',
      },
    });
    const input = await inputOf(issue, 'permission', { kind: 'deny' });
    interaction.status = 'rejected';
    interaction.result = { version: 1, outcome: 'rejected', reason: FOREIGN };
    expect(await repeatAfterRestart(input)).toMatchObject({ status: 'done' });
    expect(world.writes).toEqual([]);
  });
});

describe.each([
  ['my review', MINE, /issues\/[^/]+$/],
  ['a review nobody holds', { status: 'in_review' }, /stalled-review-decision$/],
])('repeating an unconfirmed approval of %s', (_name, patch, write) => {
  const note = 'Super.\\nĎakujem.';

  it('recognises my own approval by its note', async () => {
    const issue = world.board.addIssue(patch);
    const input = await inputOf(issue, 'review', { kind: 'approve', note });
    await loseDelivered(input, write, /comments$/);
    expect(await repeatAfterRestart(input)).toEqual({ status: 'done', value: null });
    expect(world.board.comments).toHaveLength(1);
    expect(world.writes).toHaveLength(1);
  });

  it('never takes a task closed by someone else for my approval with a note', async () => {
    const issue = world.board.addIssue(patch);
    const input = await inputOf(issue, 'review', { kind: 'approve', note });
    await loseUndelivered(input, write, () => {
      issue.status = 'done';
      world.board.addComment(issue.id, 'Super.\nĎakujem.', {
        authorType: 'user',
        authorAgentId: null,
        authorUserId: 'colleague',
      });
    });
    await expect(repeatAfterRestart(input)).rejects.toMatchObject(CHANGED);
    expect(world.stub.tasks.bodies).toEqual([]);
  });

  it('takes a closed task for approved when I left no note', async () => {
    const issue = world.board.addIssue(patch);
    const input = await inputOf(issue, 'review', { kind: 'approve' });
    issue.status = 'done';
    expect(await repeatAfterRestart(input)).toMatchObject({ status: 'done' });
    expect(world.writes).toEqual([]);
  });
});
