import {
  DeliveryUncertainError,
  isEngineError,
  ProviderError,
  ReauthorizationRequiredError,
} from '../../../errors';

export const CHAT_UNREACHABLE_MESSAGE = 'Slack je nedostupný. Skús to neskôr.';
export const CHAT_FOREIGN_PLACE_MESSAGE = 'Konverzácia nepatrí do zvoleného workspace.';
export const CHAT_STOPPED_MESSAGE = 'Načítanie správ sa zastavilo.';
export const CHAT_MISSING_SECRET_MESSAGE = 'Chýbajú prihlasovacie údaje. Pripoj workspace znova.';
export const CHAT_READ_ONLY_MESSAGE = 'Toto pripojenie je len na čítanie.';
export const CHAT_NOT_OWN_MESSAGE = 'Upraviť alebo zmazať sa dá len vlastná správa.';
export const CHAT_UNCERTAIN_MESSAGE = 'Odoslanie správy sa nepodarilo potvrdiť.';
export const CHAT_UNSUPPORTED_MESSAGE = 'Táto služba zatiaľ nie je podporovaná.';
export const CHAT_EXTERNAL_FILE_MESSAGE = 'Súbor je uložený mimo Slacku. Otvor ho cez jeho odkaz.';
export const CHAT_FILE_TOO_LARGE_MESSAGE = 'Súbor je väčší ako 25 MB.';

export const isChatAuthFailure = (error: unknown): error is ReauthorizationRequiredError =>
  error instanceof ReauthorizationRequiredError;

export const toChatError = (error: unknown): Error => {
  if (isEngineError(error)) {
    return error;
  }
  return new ProviderError(CHAT_UNREACHABLE_MESSAGE, { cause: error });
};

export const toDeliveryError = (error: unknown): Error => {
  if (isEngineError(error)) {
    return error;
  }
  return new DeliveryUncertainError(CHAT_UNCERTAIN_MESSAGE, { cause: error });
};
