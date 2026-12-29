const MAX_SHOWN = 80;

export const mailName = (subject: string): string => {
  if (subject === '') {
    return '„(bez predmetu)“';
  }
  return subject.length > MAX_SHOWN ? `„${subject.slice(0, MAX_SHOWN)}…“` : `„${subject}“`;
};
