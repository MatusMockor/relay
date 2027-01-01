import type { AgentAction, LaunchRequest } from '../contract';
import { singleLine } from './text';

const MAX_SNIPPET_LENGTH = 70;

const TITLE_PREFIX: Readonly<Record<AgentAction, string>> = {
  check: 'Kontrola',
  propose: 'Návrh opravy',
  fix: 'Oprava',
};

export const buildLaunchTitle = ({ choice, container, messages }: LaunchRequest): string => {
  const text = messages.map((message) => message.text.trim()).find((value) => value !== '');
  const snippet = singleLine(text ?? container.name ?? '', MAX_SNIPPET_LENGTH);
  if (container.kind === 'own' && snippet !== '') {
    return snippet;
  }
  return snippet === ''
    ? TITLE_PREFIX[choice.action]
    : `${TITLE_PREFIX[choice.action]}: ${snippet}`;
};
