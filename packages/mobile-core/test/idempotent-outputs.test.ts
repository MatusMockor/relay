import {
  AutomationEntrySchema,
  AutomationSchema,
  isUnsupportedAutomation,
  isUnsupportedSplit,
  SplitEntrySchema,
  SplitSchema,
  UnsupportedAutomationSchema,
  UnsupportedSplitSchema,
} from '@relay/shared/domain';
import {
  type IpcInvokeDefinition,
  ipcInvokeChannels,
  type IpcStreamDefinition,
  ipcStreamChannels,
} from '@relay/shared/ipc';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { MOBILE_RESULT_SCHEMAS } from '../src/protocol/mobile-request';
import { AuthBrowseResultSchema } from '../src/protocol/platform-call';
import { TokenHttpResponseSchema } from '../src/protocol/token-grant';
import {
  AUDITED_TRANSFORMS,
  SUPPORTED_AUTOMATION,
  SUPPORTED_SPLIT,
} from './support/audited-transforms';
import { forbiddenNodes } from './support/forbidden-nodes';

const INVOKE_CHANNELS: Readonly<Record<string, IpcInvokeDefinition>> = ipcInvokeChannels;

const STREAM_CHANNELS: Readonly<Record<string, IpcStreamDefinition>> = ipcStreamChannels;

const AUDITED: ReadonlySet<unknown> = new Set(AUDITED_TRANSFORMS.map(({ schema }) => schema));

const PLATFORM_RESULTS: [string, z.ZodType][] = [
  ['oauth.browse result', AuthBrowseResultSchema],
  ['oauth.token result', TokenHttpResponseSchema],
];

const ENTRY_DELEGATES: [string, z.ZodType][] = [
  ['SplitSchema behind SplitEntrySchema', SplitSchema],
  ['UnsupportedSplitSchema behind SplitEntrySchema', UnsupportedSplitSchema],
  ['AutomationSchema behind AutomationEntrySchema', AutomationSchema],
  ['UnsupportedAutomationSchema behind AutomationEntrySchema', UnsupportedAutomationSchema],
];

const outputSchemas = (): [string, z.ZodType][] => [
  ...Object.entries(INVOKE_CHANNELS).map(([channel, definition]): [string, z.ZodType] => [
    `${channel} output`,
    definition.output,
  ]),
  ...Object.entries(STREAM_CHANNELS).map(([channel, definition]): [string, z.ZodType] => [
    `${channel} event`,
    definition.event,
  ]),
  ...Object.entries(MOBILE_RESULT_SCHEMAS).map(([kind, schema]): [string, z.ZodType] => [
    `${kind} result`,
    schema,
  ]),
  ...PLATFORM_RESULTS,
  ...ENTRY_DELEGATES,
];

describe('bridge output schemas', () => {
  it('walks every output schema', () => {
    expect(outputSchemas().length).toBeGreaterThan(50);
  });

  it('contain no transform, pipe or overwrite besides the audited ones', () => {
    const found = outputSchemas().flatMap(([label, schema]) =>
      forbiddenNodes(schema, label, AUDITED),
    );

    expect(found).toEqual([]);
  });

  it.each(AUDITED_TRANSFORMS)(
    '$name gives the same value when parsed twice',
    ({ schema, samples }) => {
      samples.forEach((sample) => {
        const once = schema.parse(sample);

        expect(schema.parse(once)).toStrictEqual(once);
      });
    },
  );

  it('samples the supported split and automation paths', () => {
    const split = SplitEntrySchema.parse(SUPPORTED_SPLIT);
    const automation = AutomationEntrySchema.parse(SUPPORTED_AUTOMATION);

    expect(isUnsupportedSplit(split)).toBe(false);
    expect(isUnsupportedAutomation(automation)).toBe(false);
    expect(automation.name).toBe('Faktúry');
  });

  it('finds a transform or a pipe when one is present', () => {
    const transformed = z.object({ items: z.array(z.string().transform((value) => value.length)) });
    const piped = z.lazy(() => z.string().pipe(z.string()));

    expect(forbiddenNodes(transformed, 'transformed')).toEqual([
      'transformed: pipe',
      'transformed: transform',
    ]);
    expect(forbiddenNodes(piped, 'piped')).toEqual(['piped: pipe']);
  });

  it('finds an overwrite that is not a known idempotent one', () => {
    const overwritten = z.object({ name: z.string().overwrite((value) => `${value}!`) });
    const trimmed = z.object({ name: z.string().trim().toLowerCase() });

    expect(forbiddenNodes(overwritten, 'overwritten')).toEqual(['overwritten: overwrite']);
    expect(forbiddenNodes(trimmed, 'trimmed')).toEqual([]);
  });
});
