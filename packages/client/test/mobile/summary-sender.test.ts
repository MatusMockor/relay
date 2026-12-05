import { createDemoMailClient } from '@relay/client/demo';
import { summarySenderOf } from '@relay/client/mobile';
import type { ThreadSummary } from '@relay/shared';
import { beforeAll, describe, expect, it } from 'vitest';

describe('list row sender', () => {
  let thread: ThreadSummary;

  beforeAll(async () => {
    const { items } = await createDemoMailClient().listThreads({ view: 'inbox', limit: 1 });
    expect(items[0]).toBeDefined();
    thread = items[0] as ThreadSummary;
  });

  it('prefers the Jira actor of a Jira thread', () => {
    const jira = { ...thread, jiraKey: 'REL-1', jiraActor: 'Peter Malý' };

    expect(summarySenderOf(jira)).toBe('Peter Malý');
  });

  it('falls back to the first participant name, then its e-mail, then Neznámy', () => {
    const plain = { ...thread, jiraKey: null, jiraActor: 'Peter Malý' };
    const jana = { name: 'Jana', email: 'jana@firma.sk' };
    const tomas = { name: null, email: 'tomas@firma.sk' };

    expect(summarySenderOf({ ...plain, participants: [jana, tomas] })).toBe('Jana');
    expect(summarySenderOf({ ...plain, participants: [tomas, jana] })).toBe('tomas@firma.sk');
    expect(summarySenderOf({ ...plain, participants: [] })).toBe('Neznámy');
  });

  it('falls back to the e-mail when the first participant has a blank name', () => {
    const plain = { ...thread, jiraKey: null, jiraActor: null };

    expect(
      summarySenderOf({ ...plain, participants: [{ name: '', email: 'prazdne@firma.sk' }] }),
    ).toBe('prazdne@firma.sk');
    expect(
      summarySenderOf({ ...plain, participants: [{ name: '   ', email: 'medzery@firma.sk' }] }),
    ).toBe('medzery@firma.sk');
  });
});
