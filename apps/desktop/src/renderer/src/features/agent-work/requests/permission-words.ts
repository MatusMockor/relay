import type { AgentWorkSourceKind } from '@relay/shared';
import { SOURCE_NAME } from '../../agents/source-meta';
import { visibleText } from './visible-command';

export interface PermissionWords {
  readonly title: string;
  readonly ending: string | null;
  readonly explanation: string | null;
}

const ENDING = /^\p{Ll}[^\n]*$/u;

export const permissionWords = (source: AgentWorkSourceKind, text: string): PermissionWords => {
  const title = `${SOURCE_NAME[source]} žiada o povolenie`;
  const shown = visibleText(text.trim());
  if (shown === '' || shown === `${title}.`) {
    return { title, ending: null, explanation: null };
  }
  return ENDING.test(shown)
    ? { title, ending: shown, explanation: null }
    : { title, ending: null, explanation: shown };
};
