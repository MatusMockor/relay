import { createContext, useContext } from 'react';

export interface PressGuard {
  readonly settling: boolean;
  readonly since: number;
}

export const OPEN_GUARD: PressGuard = { settling: false, since: 0 };

export const PressGuardContext = createContext<PressGuard>(OPEN_GUARD);

export const usePressGuard = (): PressGuard => useContext(PressGuardContext);
