import { createContext, useContext } from 'react';

export const SignInRequestContext = createContext<() => void>(() => undefined);

export const useSignInRequest = (): (() => void) => useContext(SignInRequestContext);
