import type { InspectedApplication, SetupPaths } from '@relay/discord-bridge';
import type { StepOutcome, StepReport } from './setup-step';

export interface SummaryInput {
  readonly application: InspectedApplication;
  readonly ownerId: string;
  readonly envFile: string;
  readonly dataDir: string;
  readonly reports: readonly StepReport[];
  readonly launcher: string;
}

const LAUNCHER = 'bin/agent-bridge';

const shellQuoted = (value: string): string => `'${value.replaceAll("'", `'\\''`)}'`;

export const launcherFor = ({ envFile, isDefaultEnvFile }: SetupPaths): string =>
  isDefaultEnvFile ? LAUNCHER : `AGENT_BRIDGE_ENV_FILE=${shellQuoted(envFile)} ${LAUNCHER}`;

const MARKS: Readonly<Record<StepOutcome, string>> = {
  done: '[OK]',
  skipped: '[PRESKOČENÉ]',
  failed: '[CHYBA]',
  unconfirmed: '[NEPOTVRDENÉ]',
};

const describeStep = ({ step, outcome }: StepReport): string => {
  const line = `  ${MARKS[outcome]} ${step.title}`;
  if (outcome === 'done') {
    return line;
  }
  if (outcome === 'unconfirmed') {
    return `${line}, prerušené počas behu, zopakuj cez: ${step.later}`;
  }
  return `${line}, dokončíš cez: ${step.later}`;
};

export const describeSummary = ({
  application,
  ownerId,
  envFile,
  dataDir,
  reports,
  launcher,
}: SummaryInput): string =>
  [
    '',
    'Súhrn',
    `  Aplikácia: ${application.name} (${application.id})`,
    `  Používateľ: ${ownerId}`,
    `  Nastavenie: ${envFile}`,
    `  Dáta: ${dataDir}`,
    ...reports.map(describeStep),
    ...(application.concerns.length > 0
      ? ['  [POZOR] Skontroluj nastavenie v Developer Portáli podľa zoznamu vyššie.']
      : []),
    '',
    `Službu spustíš cez: ${launcher} start`,
  ].join('\n');
