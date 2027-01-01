import type { AgentWorkDetail, AgentWorkEntry, AgentWorkEvent } from '@relay/shared/domain';
import { describe, expect, it } from 'vitest';
import { ConversationState } from '../src/hermes/work/conversation-state';
import { DetailPublisher } from '../src/hermes/work/detail-publisher';
import { TranscriptWindow } from '../src/hermes/work/transcript-window';
import { hermesRef } from './support/hermes-work';

const rowsOf = (from: number, count: number) =>
  Array.from({ length: count }, (_, index) => ({
    role: 'user',
    row_id: from + index,
    text: `Správa ${String(from + index)}`,
    display_metadata: { submission_id: `input-${String(from + index)}` },
    content: null,
  }));

const pageOf = (from: number) => ({ rows: rowsOf(from, 100), next_cursor: null, reset: true });

describe('the upkeep of an open Hermes conversation', () => {
  it('remembers sent messages only while they are shown or waited for', () => {
    const window = new TranscriptWindow();
    for (let from = 1; from <= 1_001; from += 50) {
      window.accept(pageOf(from), ['input-1']);
    }
    expect(window.rows.length).toBeLessThanOrEqual(300);
    expect(['input-1', 'input-2', 'input-1100'].map((id) => window.holds(id))).toEqual([
      true,
      false,
      true,
    ]);
    window.accept(pageOf(1_051), []);
    expect(window.holds('input-1')).toBe(false);
  });

  it('never serialises an unchanged entry to compare it', () => {
    let serialised = 0;
    const entry = (id: string, markdown: string): AgentWorkEntry =>
      Object.assign(
        {
          kind: 'message' as const,
          id,
          author: { kind: 'agent' as const, name: 'Hermes' },
          at: null,
          markdown,
          streaming: false,
          files: [],
          requestKey: null,
        },
        {
          toJSON: () => {
            serialised += 1;
            return { id, markdown };
          },
        },
      );
    const state = new ConversationState(hermesRef('live'), () => new Date(0));
    const old = Array.from({ length: 50 }, (_, index) => entry(`row:${String(index)}`, 'Staré'));
    const shown: AgentWorkDetail = { ...state.detail(), entries: [...old, entry('last', 'Za')] };
    const grown: AgentWorkDetail = { ...shown, entries: [...old, entry('last', 'Začiatok')] };
    const details = [shown, grown];
    const events: AgentWorkEvent[] = [];
    const publisher = new DetailPublisher(
      () => details.shift() ?? grown,
      (event) => {
        events.push(event);
      },
    );
    publisher.publish();
    publisher.publish();
    expect(events).toMatchObject([{ type: 'detail' }, { type: 'entry', entry: { id: 'last' } }]);
    expect(serialised).toBe(2);
  });
});
