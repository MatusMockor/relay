import type { AgentAction, LaunchFolder } from '../contract';
import type { LaunchPromptInput } from './prompt-input';
import { singleLine } from './text';

const MAX_NAME_LENGTH = 200;
const MAX_PATH_LENGTH = 1_000;

const folderLines = (folder: LaunchFolder | null, action: AgentAction): string[] => {
  if (folder === null) {
    return [];
  }
  const name = singleLine(folder.name, MAX_NAME_LENGTH);
  if (action === 'fix') {
    return [`Priečinok v projekte: ${name}. Pracuj iba v jeho worktree.`];
  }
  return [
    `Priečinok v projekte: ${name} (${singleLine(folder.path, MAX_PATH_LENGTH)}). Pracuj iba v ňom.`,
  ];
};

export const workplaceLines = ({
  folder,
  projectTitle,
  request,
}: Pick<LaunchPromptInput, 'folder' | 'projectTitle' | 'request'>): string[] => [
  `Projekt: ${singleLine(projectTitle, MAX_NAME_LENGTH)}`,
  ...folderLines(folder, request.choice.action),
  'Platia pravidlá Fleet (CLAUDE.md a AGENTS.md).',
];
