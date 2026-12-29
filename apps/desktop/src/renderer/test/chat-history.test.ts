import { describe, expect, it } from 'vitest';
import { CHAT_HISTORY_MAX_CHARS, historyOf } from '../src/features/side/chat-history';
import { type ChatTurn, newTurn, type TurnStatus } from '../src/features/side/chat-turn';
import { citationAt } from '../src/features/side/citation/citation';

const turn = (question: string, answer: string, status: TurnStatus = 'done'): ChatTurn => ({
  ...newTurn(question, { kind: 'chatAnswer', question, threadId: null, history: [] }),
  answer,
  status,
});

const questions = (turns: readonly ChatTurn[]) =>
  historyOf(turns)
    .filter(({ role }) => role === 'user')
    .map(({ text }) => text);

const half = 'a'.repeat(CHAT_HISTORY_MAX_CHARS / 2 - 1);

describe('AI chat history', () => {
  it('drops the oldest exchanges over the limit and never splits one', () => {
    expect(questions([turn('1', half), turn('2', half)])).toEqual(['1', '2']);
    expect(questions([turn('1', half), turn('2', half), turn('3', 'x')])).toEqual(['2', '3']);
    expect(historyOf([turn('1', half), turn('2', half), turn('3', 'x')])).toHaveLength(4);
  });

  it('does not bring back an older exchange behind a dropped one', () => {
    expect(questions([turn('1', 'x'), turn('2', half + half), turn('3', 'x')])).toEqual(['3']);
  });

  it('counts the quoted text of earlier questions', () => {
    const quoted = citationAt(1, half.slice(0, 16_000), { start: 0, end: 16_000 });
    expect(quoted).not.toBeNull();
    const citing = { ...turn('2', half), citations: quoted === null ? [] : [quoted] };

    expect(questions([turn('1', 'x'.repeat(4_100)), citing])).toEqual(['2']);
    expect(historyOf([citing])[0]?.quote?.[0]?.text).toHaveLength(16_000);
  });

  it('keeps only finished questions', () => {
    const turns = [
      turn('1', 'chyba', 'error'),
      turn('2', 'časť', 'cancelled'),
      turn('3', '', 'running'),
      turn('4', 'hotovo'),
    ];
    expect(questions(turns)).toEqual(['4']);
  });
});
