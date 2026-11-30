import { createContext, type ReactNode, useContext } from 'react';
import type { MailClient } from '../MailClient';

const ClientContext = createContext<MailClient | null>(null);

export function ClientProvider({
  client,
  children,
}: {
  readonly client: MailClient;
  readonly children: ReactNode;
}) {
  return <ClientContext.Provider value={client}>{children}</ClientContext.Provider>;
}

export const useClient = (): MailClient => {
  const client = useContext(ClientContext);
  if (client === null) {
    throw new Error('ClientProvider chýba');
  }
  return client;
};
