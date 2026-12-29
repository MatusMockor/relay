import { isAbsolute } from 'node:path';
import { SnowflakeSchema } from '../config/bridge-env';
import type { PrivateFileContent } from '../secrets/private-file-set';
import { type EnvEdits, editEnvText } from './edit-env-text';
import type { PreviousValue, SettingsChange, SetupDraft } from './settings-repository';
import type { SetupPaths } from './setup-paths';
import type { StoredFiles, StoredValues } from './stored-files';

export interface SettingsPlan {
  readonly dataDir: string;
  readonly values: StoredValues;
  readonly changes: readonly SettingsChange[];
  readonly contents: readonly PrivateFileContent[];
  readonly replacedTokenFile: string | null;
}

export const nonEmpty = (value: string | undefined): string | null =>
  value === undefined || value === '' ? null : value;

const envEdits = (files: StoredFiles, wanted: Readonly<Record<string, string | null>>): EnvEdits =>
  new Map(Object.entries(wanted).filter(([name, value]) => nonEmpty(files.values[name]) !== value));

const previousValue = (value: string | null): PreviousValue => {
  if (value === null) {
    return { state: 'missing' };
  }
  const isValid = isAbsolute(value) || SnowflakeSchema.safeParse(value).success;
  return isValid ? { state: 'valid', value } : { state: 'invalid' };
};

const valueChanges = (edits: EnvEdits, values: StoredValues): SettingsChange[] =>
  [...edits].flatMap(([name, after]): SettingsChange[] =>
    after === null
      ? []
      : [{ kind: 'value', name, before: previousValue(nonEmpty(values[name])), after }],
  );

const withEdits = (values: StoredValues, edits: EnvEdits): StoredValues => ({
  ...values,
  ...Object.fromEntries([...edits].map(([name, value]) => [name, value ?? undefined])),
});

export const planSettings = (
  files: StoredFiles,
  draft: SetupDraft,
  paths: SetupPaths,
  newTokenFile: string,
): SettingsPlan => {
  const keepsInlineToken = files.inlineToken === draft.botToken;
  const writesToken = !keepsInlineToken && files.fileToken !== draft.botToken;
  const dataDir = nonEmpty(files.values['AGENT_BRIDGE_DATA_DIR']) ?? paths.dataDir;
  const edits = envEdits(files, {
    DISCORD_APPLICATION_ID: draft.applicationId,
    DISCORD_OWNER_ID: draft.ownerId,
    ...(!keepsInlineToken && {
      DISCORD_BOT_TOKEN: null,
      DISCORD_BOT_TOKEN_FILE: writesToken ? newTokenFile : files.tokenFile,
    }),
    AGENT_BRIDGE_DATA_DIR: dataDir,
  });
  const changesToken = writesToken || edits.has('DISCORD_BOT_TOKEN');
  return {
    dataDir,
    values: withEdits(files.values, edits),
    changes: [
      ...valueChanges(edits, files.values),
      ...(changesToken ? [{ kind: 'token' as const }] : []),
    ],
    contents: [
      ...(writesToken ? [{ path: newTokenFile, content: `${draft.botToken}\n` }] : []),
      ...(edits.size > 0
        ? [{ path: paths.envFile, content: editEnvText(files.envText, edits) }]
        : []),
    ],
    replacedTokenFile: writesToken ? files.tokenFile : null,
  };
};
