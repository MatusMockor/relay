import { z } from 'zod';
import { parseJson } from '../../http/parse-reply';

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

const hasFailed = ({ error, exit_code: code }: CommandResult): boolean =>
  Boolean(error) || (code ?? 0) !== 0;

const COMMANDS: ReadonlySet<string> = new Set(['terminal', 'execute_code']);

export const isCommand = (name: string | null | undefined): boolean => COMMANDS.has(name ?? '');

export const isFailedCommand = (name: string | null | undefined, result: unknown): boolean => {
  const { data } = ResultSchema.safeParse(typeof result === 'string' ? parseJson(result) : result);
  if (!isCommand(name) || data === undefined) {
    return false;
  }
  return UNRUN_STATUSES.has(data.status ?? '') || data.executed === false || hasFailed(data);
};
