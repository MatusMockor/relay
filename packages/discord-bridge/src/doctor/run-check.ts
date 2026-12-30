import { ConfigurationError } from '../config/configuration-error';
import { summarizeFailure } from '../discord/log';
import { type CheckResult, type DoctorCheck, failed } from './doctor-check';

const describeCrash = (error: unknown): CheckResult => {
  if (error instanceof ConfigurationError) {
    return failed(error.message);
  }
  const { name, code } = summarizeFailure(error);
  return failed(`kontrola zlyhala (${code ?? name})`);
};

export const runCheck = async (check: DoctorCheck): Promise<CheckResult> => {
  try {
    return await check.run();
  } catch (error) {
    return describeCrash(error);
  }
};
