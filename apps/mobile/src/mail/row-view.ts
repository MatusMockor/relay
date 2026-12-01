import { createContext, useContext } from 'react';
import type { MailView } from '../state/mobile-ui-store';

const RowViewContext = createContext<MailView | null>(null);

export const RowViewProvider = RowViewContext.Provider;

export const useRowView = (): MailView | null => useContext(RowViewContext);
