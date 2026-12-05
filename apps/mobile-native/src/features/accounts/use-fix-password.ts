import type { MailClient } from '@relay/client';
import { queryKeys } from '@relay/client/react';
import { useNavigation } from '@react-navigation/native';
import type { MailAccount } from '@relay/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import type { RootNavigation } from '../../navigation/routes';
import { fixPasswordProblems } from './fix-password-pipeline';

const MISSING_PASSWORD = 'Doplň heslo k schránke.';

export const useFixPassword = (client: MailClient, account: MailAccount) => {
  const navigation = useNavigation<RootNavigation>();
  const queryClient = useQueryClient();
  const [password, setPassword] = useState('');
  const latest = useRef(password);
  const [fieldError, setFieldError] = useState<string | null>(null);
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

  const change = (text: string) => {
    latest.current = text;
    setPassword(text);
    setFieldError(null);
    setProblems([]);
  };

  const submit = async () => {
    if (submitting.current) {
      return;
    }
    const submitted = latest.current;
    setProblems([]);
    if (submitted === '') {
      setFieldError(MISSING_PASSWORD);
      return;
    }
    submitting.current = true;
    setBusy(true);
    const found = await fixPasswordProblems(client, account, submitted);
    if (found.length === 0) {
      await queryClient.invalidateQueries({ queryKey: queryKeys.accounts() });
      if (mounted.current) {
        navigation.goBack();
      }
      return;
    }
    submitting.current = false;
    if (mounted.current) {
      setProblems(found);
      setBusy(false);
    }
  };

  return { password, fieldError, problems, busy, change, submit };
};
