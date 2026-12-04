import {
  type AccountFormValues,
  type ConnectionSecurity,
  guessSettings,
  type ServerField,
  type ServerSecurity,
  securityOfSettings,
} from '@relay/client/accounts';

export type Protocol = keyof ServerSecurity;

const PROTOCOL_FIELDS: Readonly<Record<Protocol, readonly ServerField[]>> = {
  imap: ['imapHost', 'imapPort'],
  smtp: ['smtpHost', 'smtpPort'],
};

const keepsOwnValue = (
  field: ServerField,
  values: AccountFormValues,
  touched: ReadonlySet<ServerField>,
): boolean => touched.has(field) && values[field] !== '';

export interface GuessInput {
  readonly current: ServerSecurity;
  readonly values: AccountFormValues;
  readonly touchedFields: ReadonlySet<ServerField>;
  readonly touchedSecurity: ReadonlySet<Protocol>;
}

export const securityAfterGuess = ({
  current,
  values,
  touchedFields,
  touchedSecurity,
}: GuessInput): ServerSecurity => {
  const guess = guessSettings(values.email);
  if (guess === null) {
    return current;
  }
  const guessed = securityOfSettings(guess);
  const pick = (protocol: Protocol): ConnectionSecurity => {
    const filledFromGuess = PROTOCOL_FIELDS[protocol].every(
      (field) => !keepsOwnValue(field, values, touchedFields),
    );
    return filledFromGuess && !touchedSecurity.has(protocol)
      ? guessed[protocol]
      : current[protocol];
  };
  return { imap: pick('imap'), smtp: pick('smtp') };
};
