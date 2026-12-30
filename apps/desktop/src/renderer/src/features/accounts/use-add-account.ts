import { describeError } from '@relay/client';
import {
  type AccountFormValues,
  EMPTY_ACCOUNT_FORM,
  optionalText,
  SERVER_FIELDS,
  type ServerField,
  validateAccountForm,
  withGuessedServers,
} from '@relay/client/accounts';
import { queryKeys, useClient } from '@relay/client/react';
import type { TestConnectionResponse } from '@relay/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { showToast } from '../../state/toast-store';
import type { InvalidAccountField } from './AccountField';
import { useSuggestedSenderName } from './suggested-sender-name';

const isServerField = (field: keyof AccountFormValues): field is ServerField =>
  (SERVER_FIELDS as readonly string[]).includes(field);

export const useAddAccount = (onDone: () => void) => {
  const client = useClient();
  const queryClient = useQueryClient();
  const suggestedSender = useSuggestedSenderName();
  const [edited, setEdited] = useState<AccountFormValues>(EMPTY_ACCOUNT_FORM);
  const [senderTouched, setSenderTouched] = useState(false);
  const [serversTouched, setServersTouched] = useState<ReadonlySet<ServerField>>(new Set());
  const values = senderTouched ? edited : { ...edited, senderName: suggestedSender };
  const [error, setError] = useState<string | null>(null);
  const [invalid, setInvalid] = useState<InvalidAccountField | null>(null);
  const [check, setCheck] = useState<TestConnectionResponse | null>(null);
  const [busy, setBusy] = useState<'test' | 'add' | null>(null);
  const [serversOpen, setServersOpen] = useState(false);
  const revision = useRef(0);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const set = (field: keyof AccountFormValues) => (event: { target: { value: string } }) => {
    revision.current += 1;
    if (field === 'senderName') {
      setSenderTouched(true);
    }
    if (isServerField(field)) {
      setServersTouched((touched) => new Set([...touched, field]));
    }
    const next = { ...values, [field]: event.target.value };
    setEdited(field === 'email' ? withGuessedServers(next, serversTouched) : next);
    setError(null);
    setInvalid(null);
    setCheck(null);
  };
  const reveal = (field: keyof AccountFormValues) => {
    if (isServerField(field)) {
      flushSync(() => {
        setServersOpen(true);
      });
    }
    document.getElementById(`acc-f-${field}`)?.focus();
  };
  const run = async (kind: 'test' | 'add') => {
    const result = validateAccountForm(values);
    if (!result.ok) {
      setCheck(null);
      setError(null);
      setInvalid({ field: result.field, message: result.error });
      reveal(result.field);
      return;
    }
    setError(null);
    setInvalid(null);
    setCheck(null);
    setBusy(kind);
    const started = revision.current;
    const current = () => mounted.current && (kind === 'add' || revision.current === started);
    try {
      if (kind === 'test') {
        const checked = await client.testConnection({
          settings: result.settings,
          password: values.password,
        });
        if (current()) {
          setCheck(checked);
        }
        return;
      }
      const account = await client.createAccount({
        provider: 'imap',
        email: values.email.trim(),
        password: values.password,
        settings: result.settings,
        displayName: optionalText(values.name) ?? undefined,
        senderName: optionalText(values.senderName),
      });
      await queryClient.invalidateQueries({ queryKey: queryKeys.accounts() });
      showToast(`Účet ${account.displayName} je pripojený`);
      if (mounted.current) {
        onDone();
      }
    } catch (failure) {
      if (current()) {
        setError(describeError(failure));
      }
    } finally {
      if (mounted.current) {
        setBusy(null);
      }
    }
  };
  const toggleServers = () => {
    setServersOpen((open) => !open);
  };
  return { values, set, run, error, invalid, check, busy, serversOpen, toggleServers };
};
