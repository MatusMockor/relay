import {
  folderDescription,
  projectDescription,
  projectTitle,
  WHOLE_PROJECT_LABEL,
} from '@relay/agent-launch/choice';
import type { LaunchFolderOption, LaunchProjectOption } from '@relay/shared';
import type { FilterOption } from './filter-options';

export const WHOLE_PROJECT = '';

const folderOption = (project: LaunchProjectOption, folder: LaunchFolderOption): FilterOption => {
  const description = folderDescription(project, folder);
  return {
    value: folder.path,
    label: folder.name,
    description: description === folder.name ? null : description,
  };
};

export const projectOption = (project: LaunchProjectOption): FilterOption => ({
  value: project.projectId,
  label: projectTitle(project),
  description: projectDescription(project),
});

export const folderOptions = (project: LaunchProjectOption): readonly FilterOption[] => [
  { value: WHOLE_PROJECT, label: WHOLE_PROJECT_LABEL, description: null },
  ...project.folders.map((folder) => folderOption(project, folder)),
];
