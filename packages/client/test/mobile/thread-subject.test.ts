import { createDemoMailClient } from '@relay/client/demo';
import { subjectWithKeyOf } from '@relay/client/mobile';
import type { ThreadSummary } from '@relay/shared';
import { describe, expect, it } from 'vitest';

describe('row subject', () => {
  it.each([
    ['[JIRA] (CMS-217) Editor stráca obrázky', 'CMS-217', 'CMS-217 Editor stráca obrázky'],
    ['', null, '(bez predmetu)'],
  ])('shows %j with Jira key %j as %j', async (subject, jiraKey, shown) => {
    const [first] = (await createDemoMailClient().listThreads({ view: 'inbox' })).items;
    expect(first).toBeDefined();
    const thread: ThreadSummary = { ...(first as ThreadSummary), subject, jiraKey };

    expect(subjectWithKeyOf(thread)).toBe(shown);
  });
});
