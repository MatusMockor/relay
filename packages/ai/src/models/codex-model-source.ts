import type { AiModelOption } from '@relay/shared/domain';
import { z } from 'zod';
import type { JsonLineSession } from '../process/json-line-session';
import {
  type CliModelSource,
  type CliModelSourceOptions,
  DEFAULT_LIST_TIMEOUT_MS,
} from './cli-model-source';
import { listInWorkspace } from './list-in-workspace';
import { parseEntries, toModelOptions } from './parse-model-entries';

const MAX_PAGES = 10;
const CLIENT_INFO = { name: 'relay', title: 'Relay', version: '1.0.0' };

const PageSchema = z.object({
  data: z.array(z.unknown()),
  nextCursor: z.string().nullish(),
});

const CodexModelSchema = z.object({
  model: z.string(),
  displayName: z.string(),
  hidden: z.boolean().default(false),
  isDefault: z.boolean().default(false),
  supportedReasoningEfforts: z.array(z.unknown()).default([]),
  defaultReasoningEffort: z.string().nullish(),
});

const CodexEffortSchema = z.object({ reasoningEffort: z.string() });

export class CodexModelSource implements CliModelSource {
  readonly runner = 'codex' as const;

  constructor(private readonly options: CliModelSourceOptions = {}) {}

  list(executable: string): Promise<AiModelOption[]> {
    const timeoutMs = this.options.timeoutMs ?? DEFAULT_LIST_TIMEOUT_MS;
    return listInWorkspace({ executable, args: ['app-server'], timeoutMs }, async (session) => {
      session.send({ id: 0, method: 'initialize', params: { clientInfo: CLIENT_INFO } });
      await session.receive((message) => readResult(message, 0));
      session.send({ method: 'initialized' });
      return toOptions(await listPages(session));
    });
  }
}

async function listPages(session: JsonLineSession): Promise<unknown[]> {
  const entries: unknown[] = [];
  let cursor: string | null = null;
  for (let id = 1; id <= MAX_PAGES; id += 1) {
    session.send({ id, method: 'model/list', params: cursor === null ? {} : { cursor } });
    const page = PageSchema.parse(await session.receive((message) => readResult(message, id)));
    entries.push(...page.data);
    cursor = page.nextCursor ?? null;
    if (cursor === null) {
      return entries;
    }
  }
  throw new Error('Codex listed more pages of models than expected');
}

function readResult(message: unknown, id: number): object | null {
  const answer = z
    .object({ id: z.literal(id), result: z.looseObject({}).optional() })
    .safeParse(message);
  if (!answer.success) {
    return null;
  }
  if (answer.data.result === undefined) {
    throw new Error('Codex refused to list its models');
  }
  return answer.data.result;
}

function toOptions(entries: readonly unknown[]): AiModelOption[] {
  return toModelOptions(
    parseEntries(entries, CodexModelSchema)
      .filter((model) => !model.hidden)
      .map((model) => ({
        id: model.model,
        label: model.displayName,
        resolvedId: null,
        efforts: parseEntries(model.supportedReasoningEfforts, CodexEffortSchema).map(
          (effort) => effort.reasoningEffort,
        ),
        defaultEffort: model.defaultReasoningEffort ?? null,
        isDefault: model.isDefault,
      })),
  );
}
