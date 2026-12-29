import type { LaunchMachine } from '../contract';

export type MachineCertainty = 'verified' | 'stale' | 'incomplete';

export interface MachineReport {
  certainty: MachineCertainty;
  machines: LaunchMachine[];
}

export interface MachineReporter {
  machineReport(): Promise<MachineReport>;
  refreshMachines(): Promise<MachineReport>;
}
