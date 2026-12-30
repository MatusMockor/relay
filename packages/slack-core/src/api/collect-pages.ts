import { CursorTrail, ProviderError } from '@relay/engine';
import { SLACK_INVALID_MESSAGE } from './slack-api-errors';

export interface CursorPage<Item> {
  readonly items: readonly Item[];
  readonly nextCursor: string | null;
}

const MAX_PAGES = 200;

export const cursorOf = (
  metadata: { readonly next_cursor?: string | null | undefined } | null | undefined,
): string | null => {
  const cursor = metadata?.next_cursor ?? '';
  return cursor === '' ? null : cursor;
};

export const collectPages = async <Item>(
  load: (cursor: string | null) => Promise<CursorPage<Item>>,
): Promise<Item[]> => {
  const items: Item[] = [];
  const trail = new CursorTrail(MAX_PAGES);
  let cursor: string | null = null;
  do {
    const loaded: CursorPage<Item> = await load(cursor);
    items.push(...loaded.items);
    cursor = trail.follow(loaded.nextCursor);
  } while (cursor !== null);
  if (trail.isCut) {
    throw new ProviderError(SLACK_INVALID_MESSAGE);
  }
  return items;
};
