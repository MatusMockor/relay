import {
  type LaunchMachine,
  type MachineReport,
  type MachineReporter,
  type MachineStatus,
  T3ClientError,
} from '@relay/agent-launch';
import { type DoctorAdvice, TERMINAL_ADVICE } from './doctor-advice';
import { type CheckResult, type DoctorCheck, failed, passed, warned } from './doctor-check';

const STATUS_NAMES: Readonly<Record<MachineStatus, string>> = {
  online: 'dostupný',
  offline: 'nedostupný',
  expired: 'prepojenie vypršalo',
};

const listed = (machines: readonly LaunchMachine[]): string =>
  machines.map(({ label, status }) => `${label} - ${STATUS_NAMES[status]}`).join(', ');

const describe = ({ certainty, machines }: MachineReport): CheckResult => {
  if (certainty === 'incomplete') {
    return failed(
      'T3 Code nevrátil zoznam strojov včas alebo ho odmietol, ich stav nie je overený. Skús to znova.',
    );
  }
  const detail = listed(machines);
  if (certainty === 'stale') {
    return warned(`posledný známy stav, teraz neoverený: ${detail}`);
  }
  if (machines.every(({ status }) => status === 'online')) {
    return passed(detail);
  }
  return warned(detail);
};

const describeFailure = (error: unknown, advice: DoctorAdvice): CheckResult => {
  if (!(error instanceof T3ClientError)) {
    throw error;
  }
  if (error.failure.kind === 'sign-in-required') {
    return failed(`T3 Code vyžaduje nové prihlásenie. ${advice.signIn}`);
  }
  return failed(`T3 Code neodpovedá. Skontroluj, či beží, a ${advice.checkedAddress}.`);
};

export const machinesCheck = (
  directory: MachineReporter,
  advice: DoctorAdvice = TERMINAL_ADVICE,
): DoctorCheck => ({
  name: 'Stroje',
  run: () =>
    directory.machineReport().then(describe, (error: unknown) => describeFailure(error, advice)),
});
