import { type ComposeRecipients, messageProblem, parseRecipients } from '@relay/client';
import { describe, expect, it } from 'vitest';

const recipients = (to: string, cc = '', bcc = ''): ComposeRecipients => ({
  to: parseRecipients(to),
  cc: parseRecipients(cc),
  bcc: parseRecipients(bcc),
});

describe('message problem', () => {
  it('names the first invalid address', () => {
    expect(messageProblem({ recipients: recipients('zle'), body: 'Ahoj' })).toBe(
      'Oprav neplatnú adresu zle',
    );
    expect(
      messageProblem({ recipients: recipients('a@b.sk', 'kopia', 'skryta'), body: 'Ahoj' }),
    ).toBe('Oprav neplatnú adresu kopia');
    expect(messageProblem({ recipients: recipients('a@b.sk', '', 'skryta'), body: 'Ahoj' })).toBe(
      'Oprav neplatnú adresu skryta',
    );
  });

  it('asks for a recipient when there is none', () => {
    expect(messageProblem({ recipients: recipients(''), body: 'Ahoj' })).toBe(
      'Doplň, komu správu posielaš',
    );
  });

  it('rejects a body of spaces', () => {
    expect(messageProblem({ recipients: recipients('a@b.sk'), body: '   ' })).toBe(
      'Správa je prázdna',
    );
  });

  it('reports the address, then the recipient and then the body', () => {
    expect(messageProblem({ recipients: recipients('zle'), body: ' ' })).toBe(
      'Oprav neplatnú adresu zle',
    );
    expect(messageProblem({ recipients: recipients(''), body: ' ' })).toBe(
      'Doplň, komu správu posielaš',
    );
  });

  it('accepts a valid recipient with a body', () => {
    expect(messageProblem({ recipients: recipients('a@b.sk'), body: 'Ahoj' })).toBeNull();
    expect(messageProblem({ recipients: recipients('', '', 'a@b.sk'), body: 'Ahoj' })).toBeNull();
  });
});
