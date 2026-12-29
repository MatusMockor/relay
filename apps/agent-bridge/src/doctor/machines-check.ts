import {
  type AgentDirectory,
  type LaunchMachine,
  type MachineStatus,
  T3ClientError,
} from '@relay/agent-launch';
import { type CheckResult, type DoctorCheck, failed, passed, warned } from './doctor-check';

const STATUS_NAMES: Readonly<Record<MachineStatus, string>> = {
  online: 'dostupný',
  offline: 'nedostupný',
  expired: 'prepojenie vypršalo',
};

const describe = (machines: readonly LaunchMachine[]): CheckResult => {
  const detail = machines
    .map(({ label, status }) => `${label} - ${STATUS_NAMES[status]}`)
    .join(', ');
  if (machines.every(({ status }) => status === 'online')) {
    return passed(detail);
  }
  return warned(detail);
};

const describeFailure = (error: unknown): CheckResult => {
  if (!(error instanceof T3ClientError)) {
    throw error;
  }
  if (error.failure.kind === 'sign-in-required') {
    return failed('T3 Code vyžaduje nové prihlásenie. Spusti: agent-bridge t3-sign-in');
  }
  return failed('T3 Code neodpovedá. Skontroluj, či beží, a adresu T3_MCP_URL.');
};

export const machinesCheck = (directory: AgentDirectory): DoctorCheck => ({
  name: 'Stroje',
  run: () => directory.machines().then(describe, describeFailure),
});
