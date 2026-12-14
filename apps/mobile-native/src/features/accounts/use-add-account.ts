import type { MailClient } from '@relay/client';
import {
  type AccountFormValues,
  type ConnectionSecurity,
  DEFAULT_SERVER_SECURITY,
  EMPTY_ACCOUNT_FORM,
  guessSettings,
  SERVER_FIELDS,
  type ServerField,
  type ServerSecurity,
  validateAccountForm,
  withGuessedServers,
} from '@relay/client/accounts';
import { queryKeys } from '@relay/client/react';
import { useNavigation } from '@react-navigation/native';
import { EmailAddressSchema } from '@relay/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';
import type { AddAccountOrigin, RootNavigation } from '../../navigation/routes';
import { ADD_FAILED, addImapAccount } from './add-account-pipeline';
import { useFinishAccountAdd, useMountedRef } from './finish-account-add';
import { SIGN_IN_BUSY } from './google/use-sign-in-flight';
import { type Protocol, securityAfterGuess } from './guessed-security';
import { useGateReleased, useRegistrationGate } from './registration-gate';

export interface FieldError {
  readonly field: keyof AccountFormValues;
  readonly message: string;
}

const isServerField = (field: keyof AccountFormValues): field is ServerField =>
  (SERVER_FIELDS as readonly string[]).includes(field);

const guessFailed = (email: string): boolean =>
  EmailAddressSchema.safeParse(email.trim()).success && guessSettings(email) === null;

export const useAddAccount = (client: MailClient, origin?: AddAccountOrigin) => {
  const navigation = useNavigation<RootNavigation>();
  const queryClient = useQueryClient();
  const [values, setValues] = useState<AccountFormValues>(EMPTY_ACCOUNT_FORM);
  const latest = useRef(values);
  const touched = useRef<ReadonlySet<ServerField>>(new Set());
  const [security, setSecurity] = useState<ServerSecurity>(DEFAULT_SERVER_SECURITY);
  const latestSecurity = useRef(security);
  const securityTouched = useRef<ReadonlySet<Protocol>>(new Set());
  const [serversOpen, setServersOpen] = useState(false);
  const [fieldError, setFieldError] = useState<FieldError | null>(null);
  const [problems, setProblems] = useState<readonly string[]>([]);
  const [busy, setBusy] = useState(false);
  const gate = useRegistrationGate();
  const mounted = useMountedRef();
  const finishAccountAdd = useFinishAccountAdd(origin);
  useGateReleased(
    useCallback(() => {
      setProblems((current) => (current.includes(SIGN_IN_BUSY) ? [] : current));
    }, []),
  );

  const updateValues = (next: AccountFormValues) => {
    latest.current = next;
    setValues(next);
  };

  const updateSecurity = (next: ServerSecurity) => {
    latestSecurity.current = next;
    setSecurity(next);
  };

  const change = (field: keyof AccountFormValues, text: string) => {
    setFieldError(null);
    setProblems([]);
    if (field !== 'email') {
      if (isServerField(field)) {
        touched.current = new Set([...touched.current, field]);
      }
      updateValues({ ...latest.current, [field]: text });
      return;
    }
    const touchedFields = touched.current;
    const touchedSecurity = securityTouched.current;
    const next = withGuessedServers({ ...latest.current, email: text }, touchedFields);
    updateValues(next);
    updateSecurity(
      securityAfterGuess({
        current: latestSecurity.current,
        values: next,
        touchedFields,
        touchedSecurity,
      }),
    );
    setServersOpen((open) => open || guessFailed(text));
  };

  const chooseSecurity = (protocol: Protocol, next: ConnectionSecurity) => {
    setProblems([]);
    securityTouched.current = new Set([...securityTouched.current, protocol]);
    updateSecurity({ ...latestSecurity.current, [protocol]: next });
  };

  const register = async (): Promise<void> => {
    const submitted = latest.current;
    const result = validateAccountForm(submitted, latestSecurity.current);
    setProblems([]);
    if (!result.ok) {
      setFieldError({ field: result.field, message: result.error });
      setServersOpen((open) => open || isServerField(result.field));
      return;
    }
    setFieldError(null);
    setBusy(true);
    const outcome = await addImapAccount(client, submitted, result.settings);
    if ('added' in outcome) {
      await queryClient.invalidateQueries({ queryKey: queryKeys.accounts() });
      finishAccountAdd(navigation, outcome.added, () => mounted.current);
      return;
    }
    if (mounted.current) {
      setProblems(outcome.problems);
      setBusy(false);
    }
  };

  const submit = async () => {
    if (!gate.claim()) {
      setProblems([SIGN_IN_BUSY]);
      return;
    }
    try {
      await register();
    } catch {
      if (mounted.current) {
        setProblems([ADD_FAILED]);
        setBusy(false);
      }
    } finally {
      gate.release();
    }
  };

  const toggleServers = () => {
    setServersOpen((open) => !open);
  };

  return {
    values,
    security,
    serversOpen,
    fieldError,
    problems,
    busy,
    change,
    chooseSecurity,
    toggleServers,
    submit,
  };
};
