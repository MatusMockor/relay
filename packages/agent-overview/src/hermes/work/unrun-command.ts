import { z } from 'zod';
import { parseJson } from '../../http/parse-reply';
import { ownEntry } from './own-entry';

const TIMED_OUT = 124;
const UNRUN_STATUSES: ReadonlySet<string> = new Set([
  'blocked',
  'pending_approval',
  'approval_required',
]);

const ResultSchema = z.object({
  status: z.string().nullish().catch(null),
  error: z.string().nullish().catch(null),
  exit_code: z.number().nullish().catch(null),
  executed: z.boolean().nullish().catch(null),
});
type CommandResult = z.infer<typeof ResultSchema>;

const REFUSED: Readonly<Record<string, (result: CommandResult) => boolean>> = {
  terminal: ({ exit_code: code }) => code !== TIMED_OUT,
  execute_code: ({ exit_code: code }) => code === null || code === undefined,
};

export const isCommand = (name: string | null | undefined): boolean =>
  ownEntry(REFUSED, name) !== undefined;

export const isUnrunCommand = (name: string | null | undefined, result: unknown): boolean => {
  const isRefused = ownEntry(REFUSED, name);
  const { data } = ResultSchema.safeParse(typeof result === 'string' ? parseJson(result) : result);
  if (isRefused === undefined || data === undefined) {
    return false;
  }
  if (UNRUN_STATUSES.has(data.status ?? '') || data.executed === false) {
    return true;
  }
  return Boolean(data.error) && isRefused(data);
};
