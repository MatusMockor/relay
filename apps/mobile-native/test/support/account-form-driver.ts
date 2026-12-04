import { fireEvent, screen, within } from '@testing-library/react-native';

export interface ServerEntry {
  readonly host: string;
  readonly port: string;
  readonly security: 'TLS' | 'STARTTLS';
}

export const openAddAccount = async (): Promise<void> => {
  await fireEvent.press(await screen.findByLabelText('Pridať IMAP účet'));
  await screen.findByLabelText('E-mail');
};

export const typeInto = async (label: string, text: string): Promise<void> => {
  await fireEvent.changeText(screen.getByLabelText(label), text);
};

export const chooseSecurity = async (
  protocol: 'IMAP' | 'SMTP',
  security: ServerEntry['security'],
): Promise<void> => {
  await fireEvent.press(securityOption(protocol, security));
};

export const securityOption = (
  protocol: 'IMAP' | 'SMTP',
  security: ServerEntry['security'],
): ReturnType<typeof screen.getByText> =>
  within(screen.getByLabelText(`Zabezpečenie ${protocol}`)).getByLabelText(security);

export const openServerSettings = async (): Promise<void> => {
  if (screen.queryByLabelText('IMAP server') !== null) {
    return;
  }
  await fireEvent.press(screen.getByLabelText('Nastavenia servera'));
};

export const fillServers = async (imap: ServerEntry, smtp: ServerEntry): Promise<void> => {
  await openServerSettings();
  await typeInto('IMAP server', imap.host);
  await typeInto('Port IMAP', imap.port);
  await chooseSecurity('IMAP', imap.security);
  await typeInto('SMTP server', smtp.host);
  await typeInto('Port SMTP', smtp.port);
  await chooseSecurity('SMTP', smtp.security);
};

export const fillAccount = async (email: string, password: string): Promise<void> => {
  await typeInto('E-mail', email);
  await typeInto('Heslo', password);
};

export const submitAccount = async (): Promise<void> => {
  await fireEvent.press(screen.getByLabelText('Pokračovať'));
};
