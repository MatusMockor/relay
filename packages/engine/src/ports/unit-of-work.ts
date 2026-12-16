import type { Repositories } from './repositories';

export interface UnitOfWork {
  run<Result>(work: (repositories: Repositories) => Promise<Result>): Promise<Result>;
  runBatch?<Result>(work: () => Promise<Result>): Promise<Result>;
}

export const runInBatch = <Result>(
  unitOfWork: UnitOfWork,
  work: () => Promise<Result>,
): Promise<Result> => (unitOfWork.runBatch === undefined ? work() : unitOfWork.runBatch(work));
