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
import { useEffect, useRef, useState } from 'react';
import type { RootNavigation } from '../../navigation/routes';
import { addAccountProblems } from './add-account-pipeline';
import { type Protocol, securityAfterGuess } from './guessed-security';

export interface FieldError {
  readonly field: keyof AccountFormValues;
  readonly message: string;
}

const isServerField = (field: keyof AccountFormValues): field is ServerField =>
  (SERVER_FIELDS as readonly string[]).includes(field);

const guessFailed = (email: string): boolean =>
  EmailAddressSchema.safeParse(email.trim()).success && guessSettings(email) === null;

export const useAddAccount = (client: MailClient) => {
  const navigation = useNavigation<RootNavigation>();
  const queryClient = useQueryClient();
  const [values, setValues] = useState<AccountFormValues>(EMPTY_ACCOUNT_FORM);
  const latest = useRef(values);
  const touched = useRef<ReadonlySet<ServerField>>(new Set());
  const [security, setSecurity] = useState<ServerSecurity>(DEFAULT_SERVER_SECURITY);
  const securityTouched = useRef<ReadonlySet<Protocol>>(new Set());
  const [serversOpen, setServersOpen] = useState(false);
  const [fieldError, setFieldError] = useState<FieldError | null>(null);
  const [problems, setProblems] = useState<readonly string[]>([]);
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const updateValues = (next: AccountFormValues) => {
    latest.current = next;
    setValues(next);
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
    const next = withGuessedServers({ ...latest.current, email: text }, touched.current);
    updateValues(next);
    setSecurity((current) =>
      securityAfterGuess({
        current,
        values: next,
        touchedFields: touched.current,
        touchedSecurity: securityTouched.current,
      }),
    );
    setServersOpen((open) => open || guessFailed(text));
  };

  const chooseSecurity = (protocol: Protocol, next: ConnectionSecurity) => {
    setProblems([]);
    securityTouched.current = new Set([...securityTouched.current, protocol]);
    setSecurity((current) => ({ ...current, [protocol]: next }));
  };

  const submit = async () => {
    if (submitting.current) {
      return;
    }
    const result = validateAccountForm(values, security);
    setProblems([]);
    if (!result.ok) {
      setFieldError({ field: result.field, message: result.error });
      setServersOpen((open) => open || isServerField(result.field));
      return;
    }
    setFieldError(null);
    submitting.current = true;
    setBusy(true);
    const found = await addAccountProblems(client, values, result.settings);
    if (found.length === 0) {
      await queryClient.invalidateQueries({ queryKey: queryKeys.accounts() });
      navigation.reset({ index: 0, routes: [{ name: 'Inbox' }] });
      return;
    }
    submitting.current = false;
    if (mounted.current) {
      setProblems(found);
      setBusy(false);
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
