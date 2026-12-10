import { createDemoMailClient, demoIds } from '@relay/client/demo';
import { threadActions } from '@relay/client/mobile';
import type { ThreadDetail, ThreadState } from '@relay/shared';
import { beforeAll, describe, expect, it } from 'vitest';

const OWN = new Set(['meno@efabrica.sk']);
const STATES: readonly ThreadState[] = ['inbox', 'reminder', 'done', 'trash', 'spam'];
const OPEN_STATES: readonly ThreadState[] = ['inbox', 'reminder', 'done'];

describe('thread actions', () => {
  let received: ThreadDetail;

  const inState = (state: ThreadState, markedDone = false): ThreadDetail => ({
    ...received,
    thread: { ...received.thread, state, markedDone },
  });

  const from = (...emails: readonly string[]): ThreadDetail['messages'] =>
    emails.flatMap((email) =>
      received.messages.slice(0, 1).map((message) => ({ ...message, from: { name: null, email } })),
    );

  beforeAll(async () => {
    received = await createDemoMailClient().getThread(demoIds.thread('z-release'));
    expect(received.messages.length).toBeGreaterThan(0);
  });

  it('offers done, remind, trash and reply in the inbox', () => {
    expect(threadActions(inState('inbox'), OWN)).toEqual(['done', 'remind', 'trash', 'reply']);
  });

  it('offers return and reply for a reminder', () => {
    expect(threadActions(inState('reminder'), OWN)).toEqual(['return', 'reply']);
  });

  it.each([true, false])(
    'offers return, trash and reply when done, with markedDone %s',
    (markedDone) => {
      expect(threadActions(inState('done', markedDone), OWN)).toEqual(['return', 'trash', 'reply']);
    },
  );

  it.each(['trash', 'spam'] as const)('offers only delete forever in %s', (state) => {
    expect(threadActions(inState(state), OWN)).toEqual(['deleteForever']);
    expect(threadActions(inState(state), OWN, 'tasks')).toEqual(['done', 'deleteForever']);
  });

  it.each(['trash', 'spam'] as const)(
    'offers delete forever in %s when every message is own',
    (state) => {
      const messages = from('meno@efabrica.sk', 'Meno@eFabrica.sk');
      expect(threadActions({ ...inState(state), messages }, OWN)).toEqual(['deleteForever']);
    },
  );

  it.each(OPEN_STATES)('offers only reply when every message is own: %s', (state) => {
    const messages = from('Meno@eFabrica.sk', 'meno@efabrica.sk');
    expect(messages).toHaveLength(2);
    expect(threadActions({ ...inState(state), messages }, OWN)).toEqual(['reply']);
    expect(threadActions({ ...inState(state), messages }, new Set(['MENO@EFABRICA.SK']))).toEqual([
      'reply',
    ]);
  });

  it('needs every message to be own, from any own account', () => {
    const mixed = { ...inState('done'), messages: from('meno@efabrica.sk', 'iny@firma.sk') };
    expect(threadActions(mixed, OWN)).toEqual(['return', 'trash', 'reply']);
    const both = { ...inState('done'), messages: from('meno@efabrica.sk', 'Meno@gmail.com') };
    expect(threadActions(both, new Set(['meno@efabrica.sk', 'meno@gmail.com']))).toEqual(['reply']);
  });

  it('does not treat a missing sender or an empty thread as own', () => {
    const anonymous = received.messages.map((message) => ({ ...message, from: null }));
    expect(threadActions({ ...inState('done'), messages: anonymous }, OWN)).toEqual([
      'return',
      'trash',
      'reply',
    ]);
    expect(threadActions({ ...inState('done'), messages: [] }, OWN)).toEqual([
      'return',
      'trash',
      'reply',
    ]);
  });

  it('offers done first for a thread opened from Úlohy', () => {
    const ownOnly = { ...inState('done'), messages: from('meno@efabrica.sk') };
    expect(threadActions(inState('inbox'), OWN, 'tasks')).toEqual([
      'done',
      'remind',
      'trash',
      'reply',
    ]);
    expect(threadActions(inState('reminder'), OWN, 'tasks')).toEqual(['done', 'return', 'reply']);
    expect(threadActions(inState('done'), OWN, 'tasks')).toEqual([
      'done',
      'return',
      'trash',
      'reply',
    ]);
    expect(threadActions(ownOnly, OWN, 'tasks')).toEqual(['done', 'reply']);
    expect(threadActions(inState('inbox'), OWN, 'mail')).toEqual([
      'done',
      'remind',
      'trash',
      'reply',
    ]);
    expect(threadActions(inState('reminder'), OWN, 'mail')).toEqual(['return', 'reply']);
    expect(threadActions(inState('done'), OWN, 'mail')).toEqual(['return', 'trash', 'reply']);
    expect(threadActions(ownOnly, OWN, 'mail')).toEqual(['reply']);
  });

  it.each(STATES)('keeps the mail actions for a thread opened from Hľadať: %s', (state) => {
    expect(threadActions(inState(state), OWN, 'search')).toEqual(
      threadActions(inState(state), OWN),
    );
  });

  it('keeps its input unchanged', () => {
    const detail = inState('inbox');
    const before = structuredClone(detail);
    threadActions(detail, OWN);
    expect(detail).toEqual(before);
  });
});
