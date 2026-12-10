import { type ComposeRecipients, messageProblem, parseRecipients } from '@relay/client';
import { describe, expect, it } from 'vitest';

const recipients = (to: string, cc = '', bcc = ''): ComposeRecipients => ({
  to: parseRecipients(to),
  cc: parseRecipients(cc),
  bcc: parseRecipients(bcc),
});

describe('message problem', () => {
  it('names the first invalid address', () => {
    expect(messageProblem(recipients('zle'))).toBe('Oprav neplatnú adresu zle');
    expect(messageProblem(recipients('a@b.sk', 'kopia', 'skryta'))).toBe(
      'Oprav neplatnú adresu kopia',
    );
    expect(messageProblem(recipients('a@b.sk', '', 'skryta'))).toBe('Oprav neplatnú adresu skryta');
  });

  it('asks for a recipient when there is none', () => {
    expect(messageProblem(recipients(''))).toBe('Doplň, komu správu posielaš');
  });

  it('reports the address before the missing recipient', () => {
    expect(messageProblem(recipients('zle'))).toBe('Oprav neplatnú adresu zle');
  });

  it('accepts a valid recipient', () => {
    expect(messageProblem(recipients('a@b.sk'))).toBeNull();
    expect(messageProblem(recipients('', '', 'a@b.sk'))).toBeNull();
  });
});
