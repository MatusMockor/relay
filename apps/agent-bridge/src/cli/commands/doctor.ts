import type { Writable } from 'node:stream';
import {
  type CheckResult,
  createDoctorChecks,
  type DoctorCheck,
  loadBridgeConfig,
  runCheck,
} from '@relay/discord-bridge';
import { type CommandHandler, ExitCode, printLine } from '../cli-context';

const MARKS: Readonly<Record<CheckResult['status'], string>> = {
  ok: '[OK]',
  warning: '[POZOR]',
  failed: '[CHYBA]',
};

const report = async (check: DoctorCheck, output: Writable): Promise<CheckResult> => {
  const result = await runCheck(check);
  printLine(output, `${MARKS[result.status]} ${check.name}: ${result.detail}`);
  return result;
};

export const runDoctor: CommandHandler = async ({ env, clock, stdout, discordApiUrl }) => {
  const config = await loadBridgeConfig(env);
  printLine(stdout, `${MARKS.ok} Nastavenie: všetky hodnoty sú platné`);
  const results: CheckResult[] = [];
  for (const check of createDoctorChecks({ config, clock, discordApiUrl })) {
    results.push(await report(check, stdout));
  }
  return results.some(({ status }) => status === 'failed') ? ExitCode.failed : ExitCode.ok;
};
