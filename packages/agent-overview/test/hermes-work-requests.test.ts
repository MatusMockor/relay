import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { AgentWorkDecision } from '@relay/shared/domain';
import type { HermesConversationStub } from './support/hermes-conversation-stub';
import { HermesStub } from './support/hermes-stub';
import { hermesRef, hermesWork, watchConversation } from './support/hermes-work';

const { signal } = new AbortController();
const ref = hermesRef('live');
const KEY = '7d1f0a52-58c2-4a0b-9d3b-0a4f6f0f1a11';
const APPROVAL = {
  kind: 'approval',
  prompt_id: 'p1',
  command: 'rm stare.txt',
  description: 'Zmazať súbor',
  choices: ['once', 'deny', 'session', 'always'],
};

let stub: HermesStub;
let live: HermesConversationStub;

beforeEach(async () => {
  stub = await new HermesStub().start();
  stub.profiles.set('work', { displayName: 'Práca' });
  live = stub.gateway.add({
    id: 'live',
    profile: 'work',
    isLive: true,
    rows: [{ role: 'user', text: 'Začni' }],
  });
  live.startTurn();
});

afterEach(async () => {
  await stub.stop();
});

const open = async (work = hermesWork(stub)) => {
  const watched = watchConversation(work, ref);
  await watched.until(({ working }) => {
    expect(working).toBe(true);
  });
  return watched;
};

const decide = (requestId: string, decision: AgentWorkDecision) => ({
  ref,
  requestId,
  decision,
  requestKey: KEY,
});

describe('requests of Hermes', () => {
  it.each([
    ['allowOnce', 'once'],
    ['deny', 'deny'],
  ] as const)('answers a permission with %s', async (kind, choice) => {
    const work = hermesWork(stub);
    const watched = await open(work);
    live.ask(APPROVAL);
    await watched.until(({ state, requests }) => {
      expect(state).toBe('needsMe');
      expect(requests).toEqual([
        {
          kind: 'permission',
          id: 'approval:p1',
          text: 'Zmazať súbor',
          command: 'rm stare.txt',
        },
      ]);
    });
    expect(live.answers).toEqual([]);
    expect(await work.decide(decide('approval:p1', { kind }), signal)).toMatchObject({
      status: 'done',
    });
    expect(live.answers).toMatchObject([{ method: 'approval.respond', prompt_id: 'p1', choice }]);
    await watched.until(({ requests, state }) => {
      expect([requests, state]).toEqual([[], 'working']);
    });
    await watched.leave();
  });

  it.each([
    ['a cut command', { command: 'x'.repeat(100_001) }],
    ['no command', { command: '' }],
    ['a change of a file', { edit: { path: 'plan.md' } }],
  ])('never offers a permission with %s', async (_name, patch) => {
    const work = hermesWork(stub);
    live.ask({ ...APPROVAL, ...patch });
    const watched = await open(work);
    expect(watched.detail?.requests).toMatchObject([{ kind: 'elsewhere', id: 'approval:p1' }]);
    const allowed = work.decide(decide('approval:p1', { kind: 'allowOnce' }), signal);
    await expect(allowed).rejects.toMatchObject({ reason: 'unsupported' });
    expect(live.answers).toEqual([]);
    await watched.leave();
  });

  it('shows a command exactly as it will run', async () => {
    const command = '  rm -rf cache \n\n';
    live.ask({ ...APPROVAL, command });
    const watched = await open();
    await watched.until(({ requests }) => {
      expect(requests).toMatchObject([{ kind: 'permission', command }]);
    });
    await watched.leave();
  });

  it('submits a choice exactly as it was shown', async () => {
    const work = hermesWork(stub);
    const watched = await open(work);
    const choices = [' pondelok (Recommended)', 'utorok '];
    live.ask({ kind: 'clarify', prompt_id: 'q1', question: 'Ktorý deň?', choices });
    await watched.until(({ requests }) => {
      expect(requests).toMatchObject([{ options: choices.map((label) => ({ label })) }]);
    });
    await work.decide(decide('clarify:q1', { kind: 'answer', optionIds: ['0'] }), signal);
    expect(live.answers).toMatchObject([{ answer: choices[0] }]);
    await watched.leave();
  });

  it.each([
    ['a long choice', { choices: ['áno', 'n'.repeat(2_001)] }],
    ['many choices', { choices: Array.from({ length: 201 }, (_, index) => String(index)) }],
    ['a long text', { question: 'x'.repeat(100_001) }],
  ])('leaves a question with %s to Hermes', async (_name, patch) => {
    const work = hermesWork(stub);
    live.ask({ kind: 'clarify', prompt_id: 'q1', question: 'Ktorý deň?', ...patch });
    live.call('srq-1', 'clarify', { questions: [{ qid: 'a', question: 'Farba?', ...patch }] });
    const watched = await open(work);
    await watched.until(({ requests }) => {
      expect(requests.map(({ kind }) => kind)).toEqual(['elsewhere', 'elsewhere']);
    });
    const answer: AgentWorkDecision = { kind: 'answer', optionIds: ['0'] };
    const answered = work.decide(decide('clarify:q1', answer), signal);
    await expect(answered).rejects.toMatchObject({ reason: 'unsupported' });
    expect(live.answers).toEqual([]);
    await watched.leave();
  });

  it('shows a request that waited before the conversation was opened', async () => {
    live.ask(APPROVAL);
    const watched = await open();
    expect(watched.detail?.requests).toHaveLength(1);
    await watched.leave();
  });

  it('drops a request that was settled elsewhere and refuses a late answer', async () => {
    const work = hermesWork(stub);
    live.ask(APPROVAL);
    const watched = await open(work);
    live.settle('p1');
    await watched.until(({ requests }) => {
      expect(requests).toEqual([]);
    });
    const late = work.decide(decide('approval:p1', { kind: 'allowOnce' }), signal);
    await expect(late).rejects.toMatchObject({
      message: 'Hermes už na túto odpoveď nečaká.',
    });
    expect(live.answers).toEqual([]);
    await watched.leave();
  });

  it('does not answer twice when the confirmation is lost', async () => {
    const work = hermesWork(stub);
    live.ask(APPROVAL);
    stub.gateway.loseReplyTo('approval.respond');
    const input = decide('approval:p1', { kind: 'allowOnce' });
    expect(await work.decide(input, signal)).toMatchObject({ status: 'uncertain' });
    expect(await work.decide(input, signal)).toEqual({ status: 'done', value: null });
    expect(live.answers).toHaveLength(1);
  });

  it('answers a question with a choice or with text', async () => {
    const work = hermesWork(stub);
    const watched = await open(work);
    const question = { kind: 'clarify', question: 'Ktorý deň?', choices: ['pondelok', 'utorok'] };
    live.ask({ ...question, prompt_id: 'q1' });
    live.ask({ ...question, prompt_id: 'q2' });
    await watched.until(({ requests }) => {
      expect(requests[0]).toEqual({
        kind: 'question',
        id: 'clarify:q1',
        text: 'Ktorý deň?',
        options: [
          { id: '0', label: 'pondelok' },
          { id: '1', label: 'utorok' },
        ],
        allowsText: true,
        multiple: false,
      });
    });
    await work.decide(decide('clarify:q1', { kind: 'answer', optionIds: ['1'] }), signal);
    const written: AgentWorkDecision = { kind: 'answer', optionIds: [], text: 'v stredu' };
    await work.decide(decide('clarify:q2', written), signal);
    expect(live.answers.map(({ answer }) => answer)).toEqual(['utorok', 'v stredu']);
    await watched.leave();
  });

  it('asks the questions of one form one after another', async () => {
    const work = hermesWork(stub);
    const watched = await open(work);
    live.call('srq-1', 'clarify', {
      questions: [
        { qid: 'a', question: 'Farba?', choices: ['modrá', 'zelená'], multi_select: true },
        { qid: 'b', question: 'Meno?', multi_select: false },
      ],
    });
    await watched.until(({ requests }) => {
      expect(requests).toMatchObject([{ id: 'ask:srq-1:a', text: 'Farba?', multiple: true }]);
    });
    const both: AgentWorkDecision = { kind: 'answer', optionIds: ['0', '1'] };
    await work.decide(decide('ask:srq-1:a', both), signal);
    await watched.until(({ requests }) => {
      expect(requests).toMatchObject([{ id: 'ask:srq-1:b', text: 'Meno?', multiple: false }]);
    });
    const name: AgentWorkDecision = { kind: 'answer', optionIds: [], text: 'Nora' };
    await work.decide(decide('ask:srq-1:b', name), signal);
    await watched.until(({ requests }) => {
      expect(requests).toEqual([]);
    });
    expect(live.answers.map(({ answer }) => answer)).toEqual(['["modrá","zelená"]', 'Nora']);
    await watched.leave();
  });

  it.each(['sudo', 'secret', 'vault.code', 'constructor'])(
    'leaves %s to Hermes and never answers it',
    async (method) => {
      const work = hermesWork(stub);
      const watched = await open(work);
      live.call('srq-2', method, { prompt: 'heslo' });
      await watched.until(({ requests }) => {
        expect(requests).toMatchObject([{ kind: 'elsewhere', id: 'ask:srq-2' }]);
        expect(JSON.stringify(requests)).not.toMatch(/priamo v Hermes/);
      });
      const denied = work.decide(decide('ask:srq-2', { kind: 'deny' }), signal);
      await expect(denied).rejects.toMatchObject({ reason: 'unsupported' });
      live.withdraw('srq-2');
      await watched.until(({ requests }) => {
        expect(requests).toEqual([]);
      });
      expect(live.answers).toEqual([]);
      await watched.leave();
    },
  );
});
