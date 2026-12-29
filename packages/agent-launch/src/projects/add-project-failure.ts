import type { AddProjectFailureReason, LaunchFailureReason } from '../contract';
import { LaunchRefusal } from '../launch/launch-failure';
import { T3ClientError } from '../ports';

const FOLDER_PROBLEM = /does not exist|not a directory/i;
const ALREADY_REGISTERED = /already registered/i;

const BY_REFUSAL: Partial<Record<LaunchFailureReason, AddProjectFailureReason>> = {
  'machine-offline': 'machine-offline',
  'machine-expired': 'machine-expired',
  'access-denied': 'access-denied',
};

const refusedBecause = (message: string): AddProjectFailureReason => {
  if (ALREADY_REGISTERED.test(message)) {
    return 'project-hidden';
  }
  return FOLDER_PROBLEM.test(message) ? 'folder-missing' : 'refused';
};

export const addProjectFailure = (error: unknown): AddProjectFailureReason => {
  if (error instanceof LaunchRefusal) {
    return BY_REFUSAL[error.reason] ?? 'unavailable';
  }
  if (!(error instanceof T3ClientError)) {
    return 'unavailable';
  }
  const { failure, message } = error;
  if (failure.kind === 'sign-in-required') {
    return 'sign-in-required';
  }
  if (failure.kind !== 'tool') {
    return 'unavailable';
  }
  if (failure.code === 'capability_denied') {
    return 'access-denied';
  }
  return failure.code === 'invalid_request' ? refusedBecause(message) : 'unavailable';
};
