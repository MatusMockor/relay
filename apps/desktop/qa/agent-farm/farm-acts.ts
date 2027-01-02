import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import type { AgentWorld } from '../agents/agent-world';
import type { HermesConversation } from '../agents/hermes/hermes-conversation';
import type { DeskIssue } from '../agents/paperclip/paperclip-issue';
import type { SourceName } from '../app/names';
import { main, openedTitle, openRunsOf } from '../agent-work/work-view';
import { reread, rowIn } from './farm-view';

export const talkCalled = ({ hermes }: AgentWorld, wanted: string): HermesConversation => {
  const talk = hermes.conversations.find(({ title }) => title === wanted);
  assert.ok(talk !== undefined, `the conversation ${wanted} exists`);
  return talk;
};

export const taskCalled = ({ paperclip }: AgentWorld, wanted: string): DeskIssue => {
  const issue = paperclip.issues.find(({ title }) => title === wanted);
  assert.ok(issue !== undefined, `the task ${wanted} exists`);
  return issue;
};

export const openRow = async (page: Page, source: SourceName, title: string): Promise<void> => {
  await openRunsOf(page, source);
  await reread(page);
  await rowIn(main(page), title).dblclick();
  await openedTitle(page, title).waitFor();
};
