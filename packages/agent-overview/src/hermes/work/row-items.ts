import { toIso } from '../../core/timestamp';
import { isFailedTurn } from '../turn-ending';
import type { HermesRow } from './hermes-work-schemas';
import { ownEntry } from './own-entry';
import { readOwnMessage } from './own-message';
import { isFailedResult } from './tool-failures';
import { isFailedCommand } from './command-failure';
import { toolItemId, type WorkItem } from './work-items';

const HIDDEN_KINDS = new Set(['hidden', 'internal_notification']);
const HEARTBEAT = /^\[Background process \S+ heartbeat #\d+ /;
const SHORTENED = '\n\n_Táto správa je skrátená, celá je v Hermes._';
const MAX_TEXT = 1_900_000;

const NOTES: Readonly<Record<string, string>> = {
  process_complete: 'Skončil proces na pozadí',
  async_delegation_complete: 'Pomocný agent dokončil prácu',
  model_switch: 'Zmenil sa model',
  personality_switch: 'Zmenil sa štýl agenta',
  auto_continue: 'Pokračuje po prerušení',
  failed_turn: 'Hermes prácu nedokončil',
  plugin_card: 'Oznámenie doplnku',
};

export const inputItemId = (submissionId: string): string => `input:${submissionId}`.slice(0, 512);

export const isNamedInput = (id: string): boolean => id.startsWith('input:');

export const momentOf = (seconds: number | null | undefined): string | null =>
  seconds === null || seconds === undefined ? null : toIso(seconds * 1000);

const shortened = (row: HermesRow, text: string): string =>
  row.truncated === true ? `${text}${SHORTENED}` : text;

const writtenBy = (row: HermesRow): { text: string; files: readonly string[] } => {
  const stored = (row.text ?? '').slice(0, MAX_TEXT);
  if (row.role !== 'user') {
    return { text: shortened(row, stored).trim(), files: [] };
  }
  const shown = row.display_metadata?.display_text;
  const { text, files, hasContext } = readOwnMessage(shown ?? stored);
  return { text: hasContext || shown ? text : shortened(row, text), files };
};

const rowIdOf = (row: HermesRow): string =>
  `row:${String(row.row_id ?? `${row.role}-${String(row.timestamp ?? 0)}`)}`;

const isHidden = (row: HermesRow): boolean =>
  HIDDEN_KINDS.has(row.display_kind ?? '') ||
  row.display_metadata?.model_only === true ||
  (row.role === 'user' && HEARTBEAT.test(row.text?.trim() ?? ''));

const noteOf = (row: HermesRow, label: string): WorkItem => {
  const failed = isFailedTurn(row);
  const detail =
    row.display_kind === 'failed_turn'
      ? (row.display_metadata?.error ?? row.text)
      : row.display_metadata?.display_text;
  return {
    kind: 'note',
    id: rowIdOf(row),
    at: momentOf(row.timestamp),
    label,
    detail: detail?.trim().slice(0, 20_000) || null,
    failed,
  };
};

export const submissionsOf = ({ display_metadata: metadata }: HermesRow): string[] => {
  const single = metadata?.submission_id;
  return [...new Set([...(single ? [single] : []), ...(metadata?.submission_ids ?? [])])];
};

const messageOf = (row: HermesRow): WorkItem | null => {
  const isMine = row.role === 'user';
  const { text, files } = writtenBy(row);
  if (text === '' && files.length === 0) {
    return null;
  }
  const keys = isMine ? submissionsOf(row) : [];
  const [submission] = keys;
  return {
    kind: 'message',
    id: submission ? inputItemId(submission) : rowIdOf(row),
    author: isMine ? 'me' : 'agent',
    at: momentOf(row.timestamp),
    text,
    files,
    keys,
    streaming: false,
  };
};

export const rowKeyOf = (row: HermesRow): string =>
  row.role === 'tool'
    ? toolItemId(row.tool_call_id ?? `${row.name ?? ''}-${String(row.timestamp ?? 0)}`)
    : rowIdOf(row);

const hasFailed = ({ name, content, has_failed: isKnownFailure }: HermesRow): boolean =>
  isKnownFailure === true || isFailedResult(content) || isFailedCommand(name, content);

export const itemOfRow = (row: HermesRow): WorkItem | null => {
  if (isHidden(row)) {
    return null;
  }
  if (row.row_kind === 'compaction') {
    return noteOf(row, 'Hermes zhrnul staršiu časť rozhovoru');
  }
  if (row.role === 'tool') {
    return {
      kind: 'tool',
      id: rowKeyOf(row),
      at: momentOf(row.timestamp),
      name: row.name ?? 'nástroj',
      context: row.context?.trim() ?? '',
      path: row.args?.path?.trim() || null,
      state: hasFailed(row) ? 'failed' : 'done',
    };
  }
  const note = ownEntry(NOTES, row.display_kind);
  if (note !== undefined) {
    return noteOf(row, note);
  }
  return row.role === 'user' || row.role === 'assistant' ? messageOf(row) : null;
};

export const itemsOfRows = (rows: readonly HermesRow[]): WorkItem[] =>
  rows.flatMap((row) => itemOfRow(row) ?? []);
