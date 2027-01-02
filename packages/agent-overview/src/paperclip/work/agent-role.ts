import type { PaperclipTaskAgent } from './paperclip-work-schemas';

const ROLES: Readonly<Record<string, string | null>> = {
  ceo: 'CEO',
  cto: 'CTO',
  cmo: 'CMO',
  cfo: 'CFO',
  security: 'Bezpečnosť',
  engineer: 'Vývoj',
  designer: 'Dizajn',
  pm: 'Produkt',
  qa: 'Testovanie',
  devops: 'Prevádzka',
  researcher: 'Výskum',
  general: null,
};

const ROLE_LIMIT = 200;

export const roleOf = ({
  title,
  role,
}: Pick<PaperclipTaskAgent, 'title' | 'role'>): string | null => {
  const own = title?.trim() ?? '';
  if (own !== '') {
    return own.slice(0, ROLE_LIMIT);
  }
  const code = role?.trim() ?? '';
  return ROLES[code] ?? (code === '' || code in ROLES ? null : code.slice(0, ROLE_LIMIT));
};
