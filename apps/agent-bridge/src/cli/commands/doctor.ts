import type { Writable } from 'node:stream';
import { createT3Services } from '../../composition/create-t3-services';
import { loadBridgeConfig } from '../../config/bridge-config';
import { ConfigurationError } from '../../config/configuration-error';
import { summarizeFailure } from '../../discord/log';
import { databaseCheck } from '../../doctor/database-check';
import { discordCheck } from '../../doctor/discord-check';
import { type CheckResult, type DoctorCheck, failed } from '../../doctor/doctor-check';
import { machinesCheck } from '../../doctor/machines-check';
import { t3SessionCheck } from '../../doctor/t3-session-check';
import { type CommandHandler, ExitCode, printLine } from '../cli-context';

const MARKS: Readonly<Record<CheckResult['status'], string>> = {
  ok: '[OK]',
  warning: '[POZOR]',
  failed: '[CHYBA]',
};

const DIRECTORY_ANSWER_MS = 15_000;

const describeCrash = (error: unknown): CheckResult => {
  if (error instanceof ConfigurationError) {
    return failed(error.message);
  }
  const { name, code } = summarizeFailure(error);
  return failed(`kontrola zlyhala (${code ?? name})`);
};

const inspect = async (check: DoctorCheck): Promise<CheckResult> => {
  try {
    return await check.run();
  } catch (error) {
    return describeCrash(error);
  }
};

const report = async (check: DoctorCheck, output: Writable): Promise<CheckResult> => {
  const result = await inspect(check);
  printLine(output, `${MARKS[result.status]} ${check.name}: ${result.detail}`);
  return result;
};

export const runDoctor: CommandHandler = async ({ env, clock, stdout, discordApiUrl }) => {
  const config = await loadBridgeConfig(env);
  printLine(stdout, `${MARKS.ok} Nastavenie: všetky hodnoty sú platné`);
  const { sessions, directory } = createT3Services({
    config,
    clock,
    answerWithinMs: DIRECTORY_ANSWER_MS,
  });
  const checks = [
    databaseCheck(config),
    discordCheck({ config, clock, apiUrl: discordApiUrl }),
    t3SessionCheck(sessions),
    machinesCheck(directory),
  ];
  const results: CheckResult[] = [];
  for (const check of checks) {
    results.push(await report(check, stdout));
  }
  return results.some(({ status }) => status === 'failed') ? ExitCode.failed : ExitCode.ok;
};
