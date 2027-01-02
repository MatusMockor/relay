import { describe, expect, it } from 'vitest';
import { EntryFeed } from '../src/hermes/work/entry-feed';
import type { WorkItem } from '../src/hermes/work/work-items';

const message = (id: string, text: string): WorkItem => ({
  kind: 'message',
  id,
  author: 'agent',
  at: null,
  text,
  files: ['plán.md'],
  keys: [],
  streaming: false,
});

const tool = (id: string, state: 'running' | 'done' | 'failed'): WorkItem => ({
  kind: 'tool',
  id,
  at: null,
  name: 'terminal',
  context: id,
  path: null,
  state,
});

describe('the entries of a Hermes conversation', () => {
  it('name their files without offering to open them', () => {
    expect(new EntryFeed().read([message('a', 'Prvá')])).toMatchObject([
      { files: [{ name: 'plán.md', size: null, canOpen: false }] },
    ]);
  });

  it('stay the same objects until their content changes', () => {
    const feed = new EntryFeed();
    const first = feed.read([message('a', 'Prvá'), tool('t1', 'running'), message('b', 'Dr')]);
    const second = feed.read([message('a', 'Prvá'), tool('t1', 'running'), message('b', 'Druhá')]);
    expect(second[0]).toBe(first[0]);
    expect(second[1]).toBe(first[1]);
    expect(second[2]).toMatchObject({ markdown: 'Druhá' });
    const third = feed.read([message('a', 'Prvá'), tool('t1', 'done'), tool('t2', 'failed')]);
    expect(third).toMatchObject([{ id: 'a' }, { state: 'done' }, { state: 'failed' }]);
  });
});
