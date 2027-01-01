import { createContext, useContext } from 'react';

export const ExactMarkdown = createContext(false);

export const useExactMarkdown = (): boolean => useContext(ExactMarkdown);
