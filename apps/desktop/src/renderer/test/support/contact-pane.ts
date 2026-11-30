import type { MailClient } from '@relay/client';
import { buildDemoState, createDemoMailClient, demoIds, type DemoState } from '@relay/client/demo';
import type { Task, TaskState, ThreadId, ThreadSummary } from '@relay/shared';
import { act, screen, within } from '@testing-library/react';
import { expect } from 'vitest';
import { setUi } from '../../src/state/ui-store';

export const sidePane = () => screen.getByRole('complementary', { name: 'Pravý panel' });

export const seededClient = (): { readonly state: DemoState; readonly client: MailClient } => {
  const state = buildDemoState(new Date());
  return { state, client: createDemoMailClient({ aiStepMs: 0, state }) };
};

export const threadIdOf = (state: DemoState, subject: string): ThreadId => {
  const found = [...state.threads.values()].find((record) => record.summary.subject === subject);
  expect(found).toBeDefined();
  return found?.summary.id ?? demoIds.thread('missing');
};

export const demoTask = (
  key: string,
  threadId: ThreadId | null,
  state: TaskState,
  minutesAgo: number,
): Task => {
  const stamp = new Date(Date.now() - minutesAgo * 60_000).toISOString();
  return {
    id: demoIds.task(key),
    userId: demoIds.user,
    threadId,
    jiraKey: null,
    title: `Úloha ${key}`,
    aiWhat: null,
    state,
    source: 'ai',
    priority: 'none',
    createdAt: stamp,
    updatedAt: stamp,
  };
};

export const showContactOf = (threadId: ThreadId): void => {
  act(() => {
    setUi({ openThreadId: threadId, rightOpen: true, rightTab: 'contact' });
  });
};

export const sectionOf = (title: string): HTMLElement => {
  const heading = within(sidePane()).getByRole('heading', { level: 4, name: title });
  const section = heading.parentElement;
  expect(section).not.toBeNull();
  return section ?? heading;
};

export const sectionRows = (title: string): string[] =>
  [...sectionOf(title).querySelectorAll('.mini > *')].map(
    (row) => row.querySelector('span')?.textContent ?? '',
  );

export const cloneThread = (
  state: DemoState,
  subject: string,
  key: string,
  patch: Partial<ThreadSummary>,
): ThreadId => {
  const original = state.threads.get(threadIdOf(state, subject));
  expect(original).toBeDefined();
  const id = demoIds.thread(`clone-${key}`);
  if (original !== undefined) {
    state.threads.set(id, {
      ...original,
      summary: { ...original.summary, id, subject: `Kópia ${key}`, ...patch },
    });
  }
  return id;
};
