import type { MailView } from '@relay/client/mobile';
import { createContext, useContext } from 'react';

const RowViewContext = createContext<MailView | null>(null);

export const RowViewProvider = RowViewContext.Provider;

export const useRowView = (): MailView | null => useContext(RowViewContext);
