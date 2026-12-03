import { describe, expect, it } from 'vitest';
import {
  type AccountFormValues,
  type ConnectionSecurity,
  DEFAULT_SERVER_SECURITY,
  EMPTY_ACCOUNT_FORM,
  guessSettings,
  securityOfSettings,
  validateAccountForm,
} from '../../src/accounts';

const form = (imapPort: string, smtpPort: string): AccountFormValues => ({
  ...EMPTY_ACCOUNT_FORM,
  email: 'meno@firma.sk',
  password: 'tajne',
  imapHost: 'imap.firma.sk',
  smtpHost: 'smtp.firma.sk',
  imapPort,
  smtpPort,
});

const secureFlags = (
  imapPort: string,
  smtpPort: string,
  security?: { imap: ConnectionSecurity; smtp: ConnectionSecurity },
) => {
  const result = validateAccountForm(form(imapPort, smtpPort), security);
  return result.ok
    ? { imap: result.settings.imap.secure, smtp: result.settings.smtp.secure }
    : null;
};

describe('account form security', () => {
  it('uses the chosen security instead of the port', () => {
    expect(secureFlags('3993', '3465', { imap: 'tls', smtp: 'tls' })).toEqual({
      imap: true,
      smtp: true,
    });
    expect(secureFlags('993', '587', { imap: 'starttls', smtp: 'starttls' })).toEqual({
      imap: false,
      smtp: false,
    });
  });

  it('desktop port inference is unchanged', () => {
    expect(secureFlags('993', '465')).toEqual({ imap: true, smtp: true });
    expect(secureFlags('143', '587')).toEqual({ imap: false, smtp: false });
    expect(secureFlags('3993', '3465')).toEqual({ imap: false, smtp: false });
  });

  it('reads the security of a preset', () => {
    const guessed = guessSettings('a@gmail.com');
    expect(guessed).not.toBeNull();
    expect(guessed === null ? null : securityOfSettings(guessed)).toEqual({
      imap: 'tls',
      smtp: 'tls',
    });
    expect(DEFAULT_SERVER_SECURITY).toEqual({ imap: 'tls', smtp: 'tls' });
  });

  it('reads STARTTLS from a preset that submits on 587', () => {
    const guessed = guessSettings('a@outlook.com');
    expect(guessed === null ? null : securityOfSettings(guessed)).toEqual({
      imap: 'tls',
      smtp: 'starttls',
    });
  });
});
