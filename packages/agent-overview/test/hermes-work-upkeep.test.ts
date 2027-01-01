import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { ConversationState } from '../src/hermes/work/conversation-state';
import { DetailPublisher } from '../src/hermes/work/detail-publisher';
import { TranscriptWindow } from '../src/hermes/work/transcript-window';
import type { SourceWorkEvent } from '../src/work/agent-work-source';
import { hermesRef } from './support/hermes-work';

const EntryIdSchema = z.object({ kind: z.literal('message'), id: z.string() });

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
    const state = new ConversationState(hermesRef('live'), () => new Date(0));
    const write = (text: string, offset: number) =>
      state.follow({
        type: 'message.delta',
        payload: { text, turn_id: 'turn-1', segment: 0, offset },
      });
    state.accept(pageOf(1), state.mark());
    state.follow({ type: 'message.start', payload: { turn_id: 'turn-1' } });
    write('Začiatok', 0);
    const events: SourceWorkEvent[] = [];
    const publisher = new DetailPublisher(
      () => state.detail(),
      (event) => {
        events.push(event);
      },
    );
    publisher.publish();
    write(' a koniec', 8);
    const serialise = vi.spyOn(JSON, 'stringify');
    publisher.publish();
    const compared = serialise.mock.calls.map(([value]) => EntryIdSchema.safeParse(value).data?.id);
    serialise.mockRestore();
    expect(events).toMatchObject([
      { type: 'detail' },
      { type: 'entry', entry: { markdown: 'Začiatok a koniec' } },
    ]);
    expect(new Set(compared)).toEqual(new Set([undefined, 'turn:turn-1:0:0']));
  });
});
