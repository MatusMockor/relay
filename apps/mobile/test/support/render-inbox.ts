import type { ThreadSummary } from '@relay/shared';
import { expect } from 'vitest';
import { type ActionClientOptions, actionClient } from './action-client';
import { expectRows } from './mail-list';
import { renderMobile } from './render-mobile';
import { rowOf } from './swipe';

export const renderInbox = async (options: ActionClientOptions = {}) => {
  const recorded = actionClient(options);
  const { items } = await recorded.base.listThreads({ view: 'inbox' });
  const first = items[0] as ThreadSummary;
  expect(first).toBeDefined();
  const now = options.now ?? (() => new Date());
  const mobile = renderMobile({ now, client: recorded.client });
  await expectRows(items);
  return { ...recorded, ...mobile, items, first, row: rowOf(first) };
};
