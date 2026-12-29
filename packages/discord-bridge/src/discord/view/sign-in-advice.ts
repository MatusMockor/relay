export const TERMINAL_SIGN_IN = 'Na serveri spusti `bin/agent-bridge t3-sign-in`';
export const RELAY_SIGN_IN = 'V Relay otvor Nastavenia > Spúšťanie z Discordu, prihlás sa';

export const signInText = (advice: string): string =>
  `Prihlásenie do T3 Code chýba alebo už neplatí. ${advice} a skús to znova.`;
