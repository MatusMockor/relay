import { assertBarInWindow } from '../app/ask-bar';
import { takeThemed } from '../capture/themed-shots';
import type { SelectionContext } from './selection-context';
import { mark, type MarkedPlace } from './text-marking';

export const takeMarked = (
  context: SelectionContext,
  name: string,
  place: MarkedPlace,
): Promise<void> =>
  takeThemed(context, name, 'page', async () => {
    await mark(context.page, place);
    await assertBarInWindow(context.page);
  });
