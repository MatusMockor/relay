import type { LauncherNewProject, LaunchProjectOption } from '@relay/shared';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import type { LauncherClient } from '../launcher-client';
import { errorText, loadFailureText } from '../launcher-labels';
import { ADD_PROJECT_FAILURES, ADDED_TEXTS } from './project-labels';

export interface ProjectList {
  readonly refreshing: boolean;
  readonly adding: boolean;
  readonly formOpen: boolean;
  readonly notice: string | null;
  readonly problem: string | null;
  readonly refresh: () => void;
  readonly add: (workspaceRoot: string) => void;
  readonly openForm: () => void;
  readonly closeForm: () => void;
  readonly reset: () => void;
}

export type ProjectsListener = (
  projects: LaunchProjectOption[],
  picked: LaunchProjectOption | null,
) => void;

export const useProjectList = (
  client: LauncherClient,
  environmentId: string | null,
  onProjects: ProjectsListener,
): ProjectList => {
  const [formOpen, setFormOpen] = useState(false);
  const refresh = useMutation({
    networkMode: 'always',
    mutationFn: (machine: string) => client.refreshProjects(machine),
    onSuccess: (answer) => {
      if (answer.status === 'ready') {
        onProjects(answer.projects, null);
      }
    },
  });
  const add = useMutation({
    networkMode: 'always',
    mutationFn: (project: LauncherNewProject) => client.addProject(project),
    onSuccess: (answer) => {
      if (answer.status === 'failed') {
        return;
      }
      setFormOpen(false);
      onProjects(answer.projects, answer.project);
    },
  });
  const reset = () => {
    refresh.reset();
    add.reset();
    setFormOpen(false);
  };
  const problems = [
    add.data?.status === 'failed' ? ADD_PROJECT_FAILURES[add.data.reason] : null,
    refresh.data?.status === 'failed' ? loadFailureText(refresh.data) : null,
    add.error === null ? null : ADD_PROJECT_FAILURES.uncertain,
    refresh.error === null ? null : errorText(refresh.error),
  ];
  return {
    refreshing: refresh.isPending,
    adding: add.isPending,
    formOpen,
    notice:
      add.data === undefined || add.data.status === 'failed' ? null : ADDED_TEXTS[add.data.status],
    problem: problems.find((text) => text !== null) ?? null,
    refresh: () => {
      if (environmentId === null) {
        return;
      }
      add.reset();
      refresh.mutate(environmentId);
    },
    add: (workspaceRoot) => {
      if (environmentId === null) {
        return;
      }
      refresh.reset();
      add.mutate({ environmentId, workspaceRoot });
    },
    openForm: () => {
      reset();
      setFormOpen(true);
    },
    closeForm: reset,
    reset,
  };
};
