import { type ComposeRecipients, messageProblem, parseRecipients } from '@relay/client';
import { describe, expect, it } from 'vitest';

const recipients = (to: string, cc = '', bcc = ''): ComposeRecipients => ({
  to: parseRecipients(to),
  cc: parseRecipients(cc),
  bcc: parseRecipients(bcc),
});

describe('message problem', () => {
  it('names the first invalid address', () => {
    expect(messageProblem({ recipients: recipients('zle'), subject: 'Ahoj' })).toBe(
      'Oprav neplatnú adresu zle',
    );
    expect(
      messageProblem({ recipients: recipients('a@b.sk', 'kopia', 'skryta'), subject: 'Ahoj' }),
    ).toBe('Oprav neplatnú adresu kopia');
    expect(
      messageProblem({ recipients: recipients('a@b.sk', '', 'skryta'), subject: 'Ahoj' }),
    ).toBe('Oprav neplatnú adresu skryta');
  });

  it('asks for a recipient when there is none', () => {
    expect(messageProblem({ recipients: recipients(''), subject: 'Ahoj' })).toBe(
      'Doplň, komu správu posielaš',
    );
  });

  it('asks for a subject when it is only spaces', () => {
    expect(messageProblem({ recipients: recipients('a@b.sk'), subject: '   ' })).toBe(
      'Doplň predmet správy',
    );
  });

  it('reports the address, then the recipient and then the subject', () => {
    expect(messageProblem({ recipients: recipients('zle'), subject: ' ' })).toBe(
      'Oprav neplatnú adresu zle',
    );
    expect(messageProblem({ recipients: recipients(''), subject: ' ' })).toBe(
      'Doplň, komu správu posielaš',
    );
  });

  it('accepts a valid recipient with a subject', () => {
    expect(messageProblem({ recipients: recipients('a@b.sk'), subject: 'Ahoj' })).toBeNull();
    expect(
      messageProblem({ recipients: recipients('', '', 'a@b.sk'), subject: 'Ahoj' }),
    ).toBeNull();
  });
});
