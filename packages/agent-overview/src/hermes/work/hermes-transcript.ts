import type { HermesWorkRef } from '@relay/shared/domain';
import type { HermesCaller } from './hermes-work-socket';
import { type HermesTranscript, HermesTranscriptSchema } from './hermes-work-schemas';
import { itemsOfRows } from './row-items';

const PAGE_ROWS = 100;
const MAX_SILENT_PAGES = 20;

const readPage = (
  caller: HermesCaller,
  ref: HermesWorkRef,
  cursor: string | null,
): Promise<HermesTranscript> =>
  caller.call(
    'session.transcript',
    {
      session_id: ref.sessionId,
      profile: ref.profile,
      limit: PAGE_ROWS,
      order: 'latest',
      inline_images: false,
      ...(cursor === null ? {} : { cursor }),
    },
    HermesTranscriptSchema,
  );

export const readTranscript = async (
  caller: HermesCaller,
  ref: HermesWorkRef,
  cursor: string | null = null,
): Promise<HermesTranscript> => {
  let page = await readPage(caller, ref, cursor);
  for (let turn = 0; turn < MAX_SILENT_PAGES; turn += 1) {
    if (page.next_cursor === null || itemsOfRows(page.rows).length > 0) {
      return page;
    }
    const older = await readPage(caller, ref, page.next_cursor);
    page = { ...older, rows: [...older.rows, ...page.rows], reset: page.reset || older.reset };
  }
  return page;
};
