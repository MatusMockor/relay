import { supportsDarkScheme } from './dark-support';
import { neutralizeColors } from './neutral-colors';

export type MailKind = 'adaptive' | 'plain' | 'designed';
export type MailScheme = 'light' | 'dark';

export const classifyMail = (html: string, scheme: MailScheme): MailKind => {
  const document = new DOMParser().parseFromString(html, 'text/html');
  const adaptive = supportsDarkScheme(document);
  if (adaptive && scheme === 'light') {
    return 'adaptive';
  }
  if (!neutralizeColors(document)) {
    return 'designed';
  }
  return adaptive ? 'adaptive' : 'plain';
};
