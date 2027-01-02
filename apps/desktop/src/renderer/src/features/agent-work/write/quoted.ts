import { visibleText } from '../requests/visible-command';

export const quoted = (text: string): string =>
  `„${visibleText(text).replace(/\s+/g, ' ').trim()}“`;
