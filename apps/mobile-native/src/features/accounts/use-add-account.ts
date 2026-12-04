import { type MailClient, MailClientError } from '@relay/client';
import {
  type AccountFormValues,
  classifyConnectionError,
  classifyConnectionTest,
  DEFAULT_SERVER_SECURITY,
  EMPTY_ACCOUNT_FORM,
  guessSettings,
  optionalText,
  SERVER_FIELDS,
  type ServerField,
  type ServerSecurity,
  securityOfSettings,
  validateAccountForm,
  withGuessedServers,
} from '@relay/client/accounts';
import { queryKeys } from '@relay/client/react';
import { useNavigation } from '@react-navigation/native';
import { EmailAddressSchema, type ImapSmtpSettings } from '@relay/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import type { RootNavigation } from '../../navigation/routes';

export interface FieldError {
  readonly field: keyof AccountFormValues;
  readonly message: string;
}

const DUPLICATE_ACCOUNT = 'Tento účet už máš pridaný.';
const ADD_FAILED = 'Účet sa nepodarilo pridať. Skús to znova.';

const isServerField = (field: keyof AccountFormValues): field is ServerField =>
  (SERVER_FIELDS as readonly string[]).includes(field);

const guessFailed = (email: string): boolean =>
  EmailAddressSchema.safeParse(email.trim()).success && guessSettings(email) === null;

const failureMessages = (failure: unknown, settings: ImapSmtpSettings): readonly string[] => {
  const problems = classifyConnectionError(failure, settings);
  if (problems.length > 0) {
    return problems.map((problem) => problem.message);
  }
  if (failure instanceof MailClientError && failure.code === 'conflict') {
    return [DUPLICATE_ACCOUNT];
  }
  return [ADD_FAILED];
};

export const useAddAccount = (client: MailClient) => {
  const navigation = useNavigation<RootNavigation>();
  const queryClient = useQueryClient();
  const [values, setValues] = useState<AccountFormValues>(EMPTY_ACCOUNT_FORM);
  const [touched, setTouched] = useState<ReadonlySet<ServerField>>(new Set());
  const [security, setSecurity] = useState<ServerSecurity>(DEFAULT_SERVER_SECURITY);
  const [securityTouched, setSecurityTouched] = useState(false);
  const [serversOpen, setServersOpen] = useState(false);
  const [fieldError, setFieldError] = useState<FieldError | null>(null);
  const [problems, setProblems] = useState<readonly string[]>([]);
  const [busy, setBusy] = useState(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const clearFeedback = () => {
    setFieldError(null);
    setProblems([]);
  };

  const changeEmail = (email: string) => {
    setValues(withGuessedServers({ ...values, email }, touched));
    const guess = guessSettings(email);
    if (guess !== null && !securityTouched) {
      setSecurity(securityOfSettings(guess));
    }
    if (guessFailed(email)) {
      setServersOpen(true);
    }
  };

  const change = (field: keyof AccountFormValues, text: string) => {
    clearFeedback();
    if (field === 'email') {
      changeEmail(text);
      return;
    }
    if (isServerField(field)) {
      setTouched((current) => new Set([...current, field]));
    }
    setValues({ ...values, [field]: text });
  };

  const chooseSecurity = (next: ServerSecurity) => {
    clearFeedback();
    setSecurityTouched(true);
    setSecurity(next);
  };

  const connect = async (settings: ImapSmtpSettings): Promise<readonly string[]> => {
    const { password } = values;
    const checked = await client.testConnection({ settings, password });
    const found = classifyConnectionTest(checked, settings);
    if (found.length > 0) {
      return found.map((problem) => problem.message);
    }
    await client.createAccount({
      provider: 'imap',
      email: values.email.trim(),
      password,
      settings,
      senderName: optionalText(values.senderName),
    });
    return [];
  };

  const submit = async () => {
    if (busy) {
      return;
    }
    const result = validateAccountForm(values, security);
    clearFeedback();
    if (!result.ok) {
      setFieldError({ field: result.field, message: result.error });
      setServersOpen((open) => open || isServerField(result.field));
      return;
    }
    setBusy(true);
    const found = await connect(result.settings).catch((failure: unknown) =>
      failureMessages(failure, result.settings),
    );
    if (found.length === 0) {
      await queryClient.invalidateQueries({ queryKey: queryKeys.accounts() });
      navigation.reset({ index: 0, routes: [{ name: 'Inbox' }] });
      return;
    }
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
