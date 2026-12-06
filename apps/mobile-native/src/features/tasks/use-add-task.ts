import { errorCopyOf } from '@relay/client/mobile';
import { queryKeys, useClient } from '@relay/client/react';
import { useNavigation } from '@react-navigation/native';
import { DEFAULT_TASK_PRIORITY, type TaskPriority, type ThreadId } from '@relay/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import type { RootNavigation } from '../../navigation/routes';
import { appToasts } from '../../ui/toasts';

export const TASK_ADDED = 'Úloha pridaná';

export interface AddTask {
  readonly title: string;
  readonly setTitle: (title: string) => void;
  readonly priority: TaskPriority;
  readonly setPriority: (priority: TaskPriority) => void;
  readonly submit: () => Promise<void>;
  readonly error: string | null;
  readonly busy: boolean;
}

const typedTitle = (title: string): string | undefined => {
  const trimmed = title.trim();
  return trimmed === '' ? undefined : trimmed;
};

export const useAddTask = (threadId: ThreadId): AddTask => {
  const client = useClient();
  const queryClient = useQueryClient();
  const navigation = useNavigation<RootNavigation>();
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<TaskPriority>(DEFAULT_TASK_PRIORITY);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);

  const fail = (caught: unknown): void => {
    const message = errorCopyOf(caught);
    saving.current = false;
    setBusy(false);
    setError(message);
    AccessibilityInfo.announceForAccessibility(message);
  };

  const finish = (): void => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.taskLists() });
    void queryClient.invalidateQueries({ queryKey: queryKeys.threadLists() });
    void queryClient.invalidateQueries({ queryKey: queryKeys.thread(threadId) });
    appToasts.show(TASK_ADDED);
    if (!navigation.isFocused()) {
      return;
    }
    navigation.goBack();
  };

  const submit = async (): Promise<void> => {
    if (saving.current) {
      return;
    }
    saving.current = true;
    setBusy(true);
    setError(null);
    try {
      await client.createTask({ threadId, title: typedTitle(title), priority });
    } catch (caught) {
      fail(caught);
      return;
    }
    finish();
  };

  return { title, setTitle, priority, setPriority, submit, error, busy };
};
