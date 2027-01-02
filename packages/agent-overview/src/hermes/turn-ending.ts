import type { AgentRunEnding } from '@relay/shared/domain';

const REASON_LIMIT = 300;

export const TAIL_LIMITS: readonly number[] = [10, 50, 200];
const TAIL_ROWS = TAIL_LIMITS.reduce((sum, limit) => sum + limit, 0);

const TURN_ROLES = new Set(['user', 'assistant', 'tool']);
const REFUSED_MESSAGE = 'content_refused';
const TYPED_MESSAGES = new Set(['failed_turn', REFUSED_MESSAGE, 'skill_invocation']);

export interface TurnRow {
  readonly role: string;
  readonly timestamp?: number | null | undefined;
  readonly display_kind?: string | null | undefined;
  readonly display_metadata?:
    | {
        readonly interrupted?: boolean | null | undefined;
        readonly error?: string | null | undefined;
        readonly error_surface?: unknown;
      }
    | null
    | undefined;
}

export type TurnEnding =
  | { readonly state: 'failed'; readonly reason: string | null; readonly at?: number | null }
  | {
      readonly state: 'done';
      readonly ending: Extract<AgentRunEnding, 'interrupted' | 'idle' | 'unverified'>;
    };

export const IDLE: TurnEnding = { state: 'done', ending: 'idle' };
export const INTERRUPTED: TurnEnding = { state: 'done', ending: 'interrupted' };

export const UNVERIFIED: TurnEnding = { state: 'done', ending: 'unverified' };

export const isFailedTurn = ({
  display_kind: kind,
  display_metadata: metadata,
}: TurnRow): boolean =>
  kind === REFUSED_MESSAGE ||
  (kind === 'failed_turn' && Boolean(metadata?.error?.trim() || metadata?.error_surface));

export const isTurnRow = ({ role, display_kind: kind }: TurnRow): boolean =>
  TURN_ROLES.has(role) && (!kind || TYPED_MESSAGES.has(kind));

export const lacksTurn = (rows: readonly TurnRow[], isWhole: boolean): boolean =>
  !rows.slice(-TAIL_ROWS).some(isTurnRow) && !(isWhole && rows.length <= TAIL_ROWS);

export const turnEndingOf = (rows: readonly TurnRow[], isWhole: boolean): TurnEnding => {
  const last = rows.findLast(isTurnRow);
  if (last === undefined) {
    return isWhole ? IDLE : UNVERIFIED;
  }
  const { role, display_kind: kind, display_metadata: metadata } = last;
  if (isFailedTurn(last)) {
    const reason = metadata?.error?.trim().slice(0, REASON_LIMIT) || null;
    return { state: 'failed', reason, at: last.timestamp ?? null };
  }
  const isCut = kind === 'failed_turn' || role === 'tool' || metadata?.interrupted === true;
  return isCut ? INTERRUPTED : IDLE;
};
