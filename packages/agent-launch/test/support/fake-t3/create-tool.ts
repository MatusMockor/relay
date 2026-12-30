import { randomUUID } from 'node:crypto';
import type { z } from 'zod';
import { FakeToolFailure } from './failure';
import { type FakeEnvironment, fakeProject, type FakeSession, isAbove, lowerOf } from './model';
import type { ProjectCreateInput } from './tool-schemas';

export const createProject = (
  environment: FakeEnvironment,
  session: FakeSession,
  { title, workspaceRoot }: z.infer<typeof ProjectCreateInput>,
) => {
  if (isAbove('full-access', lowerOf(session.access, environment.access))) {
    return new FakeToolFailure(
      'capability_denied',
      'Changing projects or environment settings needs a full-access client.',
    );
  }
  if (environment.projects.some((project) => project.workspaceRoot === workspaceRoot)) {
    return new FakeToolFailure(
      'invalid_request',
      'The workspace is already registered to a project.',
    );
  }
  const trackedFolders = environment.folders[workspaceRoot];
  if (trackedFolders === undefined) {
    return new FakeToolFailure(
      'invalid_request',
      `Workspace root does not exist: ${workspaceRoot}`,
    );
  }
  const project = fakeProject({
    id: `project-${randomUUID()}`,
    title,
    workspaceRoot,
    trackedFolders,
    repositoryIdentity: null,
  });
  environment.projects.push(project);
  return project;
};
