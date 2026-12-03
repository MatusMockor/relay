export interface Scheduler {
  yield(): Promise<void>;
}
