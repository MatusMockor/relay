import type { AiModelOption } from '@relay/shared/domain';
import { z } from 'zod';
import {
  type CliModelSource,
  type CliModelSourceOptions,
  DEFAULT_LIST_TIMEOUT_MS,
} from './cli-model-source';
import { listInWorkspace } from './list-in-workspace';
import { parseEntries, toModelOptions } from './parse-model-entries';

const REQUEST_ID = 'relay-models';
const AUTOMATIC_MODEL = 'default';

const LIST_ARGS: readonly string[] = [
  '-p',
  '--input-format',
  'stream-json',
  '--output-format',
  'stream-json',
  '--verbose',
  '--no-session-persistence',
  '--strict-mcp-config',
  '--setting-sources',
  '',
];

const AnswerSchema = z.object({
  type: z.literal('control_response'),
  response: z.object({
    request_id: z.literal(REQUEST_ID),
    response: z.object({ models: z.array(z.unknown()) }).optional(),
  }),
});

const ClaudeModelSchema = z.object({
  value: z.string(),
  displayName: z.string(),
  resolvedModel: z.string().nullish(),
  supportedEffortLevels: z.array(z.string()).nullish(),
});

export class ClaudeModelSource implements CliModelSource {
  readonly runner = 'claude' as const;

  constructor(private readonly options: CliModelSourceOptions = {}) {}

  list(executable: string): Promise<AiModelOption[]> {
    const timeoutMs = this.options.timeoutMs ?? DEFAULT_LIST_TIMEOUT_MS;
    return listInWorkspace({ executable, args: LIST_ARGS, timeoutMs }, async (session) => {
      session.send({
        type: 'control_request',
        request_id: REQUEST_ID,
        request: { subtype: 'initialize' },
      });
      return toOptions(await session.receive(readModels));
    });
  }
}

function readModels(message: unknown): unknown[] | null {
  const answer = AnswerSchema.safeParse(message);
  if (!answer.success) {
    return null;
  }
  const result = answer.data.response.response;
  if (result === undefined) {
    throw new Error('Claude Code refused to list its models');
  }
  return result.models;
}

function toOptions(entries: readonly unknown[]): AiModelOption[] {
  const models = parseEntries(entries, ClaudeModelSchema);
  const automatic = models.find((model) => model.value === AUTOMATIC_MODEL);
  const listed = models.filter((model) => model.value !== AUTOMATIC_MODEL);
  const automaticId = automatic?.resolvedModel ?? null;
  const defaultModel =
    automaticId === null
      ? undefined
      : listed.find((model) => (model.resolvedModel ?? model.value) === automaticId);
  return toModelOptions(
    listed.map((model) => ({
      id: model.value,
      label: model.displayName,
      resolvedId: model.resolvedModel ?? null,
      efforts: model.supportedEffortLevels ?? [],
      defaultEffort: null,
      isDefault: model === defaultModel,
    })),
  );
}
