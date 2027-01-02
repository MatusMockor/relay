import type { AgentWorkDetail } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { HermesConversationStub, StubRow } from './support/hermes-conversation-stub';
import { HermesStub } from './support/hermes-stub';
import { hermesRef, hermesWork, takePart, watchConversation } from './support/hermes-work';

const written = (id: string, path: string, name = 'write_file'): StubRow => ({
  role: 'tool',
  tool_call_id: id,
  name,
  context: path,
  args: { path },
});

let stub: HermesStub;
let conversation: HermesConversationStub;

beforeEach(async () => {
  stub = await new HermesStub().start();
  stub.profiles.set('work', {});
  conversation = stub.gateway.add({
    id: 'a',
    profile: 'work',
    rows: [
      { role: 'user', text: 'Pozri @file:/data/zadanie.md' },
      written('t1', '/srv/projekt/plan.md'),
      written('t2', '/srv/projekt/rozpočet.md'),
      written('t3', 'poznámky.md', 'read_file'),
      { role: 'assistant', text: 'Ešte úprava.' },
      written('t4', '/srv/projekt/plan.md', 'patch'),
    ],
  });
});

afterEach(async () => {
  await stub.stop();
});

const namesOf = ({ outputs }: AgentWorkDetail) =>
  outputs.items.flatMap((item) => (item.kind === 'file' ? [item.file.name] : []));

describe('the files of a Hermes conversation', () => {
  it('are the written and attached ones, newest first and each once', async () => {
    const watched = watchConversation(hermesWork(stub), hermesRef('a'));
    await watched.until((detail) => {
      expect(namesOf(detail)).toEqual(['plan.md', 'rozpočet.md', 'zadanie.md']);
    });
    const { entries = [], outputs } = watched.detail ?? {};
    expect(outputs?.complete).toBe(true);
    const ids = entries.map(({ id }) => id);
    outputs?.items.forEach((item) => {
      expect(item.kind === 'file' && ids.includes(item.entryId ?? '')).toBe(true);
    });
    await watched.leave();
  });

  it('are incomplete while older messages are not loaded', async () => {
    Array.from({ length: 250 }, (_, index) =>
      conversation.add({ role: 'assistant', text: `Správa ${String(index)}` }),
    );
    conversation.add(written('t9', 'nový.md'));
    const watched = watchConversation(hermesWork(stub), hermesRef('a'));
    await watched.until((detail) => {
      expect([namesOf(detail), detail.outputs.complete]).toEqual([['nový.md'], false]);
    });
    await watched.leave();
  });

  it('appear live once they are written and not when the write failed', async () => {
    conversation.isLive = true;
    const work = hermesWork(stub);
    const watched = watchConversation(work, hermesRef('a'));
    await takePart(work, conversation);
    conversation.startTurn();
    const args = { path: '/srv/živý.md' };
    const failed = { tool_id: 'x1', name: 'write_file', context: 'zlý', args: { path: 'zlý.md' } };
    conversation.emit('tool.start', failed);
    conversation.emit('tool.complete', { ...failed, is_error: true, result: 'chyba' });
    const tool = { tool_id: 'x2', name: 'write_file', context: 'živý', args };
    conversation.emit('tool.start', tool);
    conversation.emit('tool.complete', { ...tool, is_error: false, result: 'ok' });
    await watched.until((detail) => {
      expect(namesOf(detail)).toEqual(['živý.md', 'plan.md', 'rozpočet.md', 'zadanie.md']);
    });
    await watched.leave();
  });
});
