import { describeError, UserFacingError } from '@relay/client';
import {
  useChatClient,
  useEditChatMessage,
  useReactToChatMessage,
  useRemoveChatMessage,
} from '@relay/client/react';
import { isExternalUrl } from '@relay/client/mail-html';
import type { ChatFile, ChatMessage } from '@relay/shared';
import { useMemo, useRef } from 'react';
import { useAppContext } from '../../../data/hooks/services-context';
import { showToast } from '../../../state/toast-store';
import type { MessageActions } from './message-actions';

export type MessageCommands = Omit<MessageActions, 'openThread' | 'pickReaction'>;

const report = (prefix: string) => (error: unknown) => {
  showToast(`${prefix}: ${describeError(error)}`);
};

export const useMessageCommands = (): MessageCommands => {
  const { platform } = useAppContext();
  const client = useChatClient();
  const { mutateAsync: edit } = useEditChatMessage();
  const { mutateAsync: remove } = useRemoveChatMessage();
  const { mutateAsync: react } = useReactToChatMessage();
  const reacting = useRef(new Set<string>());
  return useMemo(() => {
    const requireClient = () => {
      if (client === null) {
        throw new UserFacingError('Slack je v Relay vypnutý');
      }
      return client;
    };
    const openPermalink = async (message: ChatMessage) => {
      const { url } = await requireClient().getPermalink(message.id);
      if (!isExternalUrl(url)) {
        throw new UserFacingError('Slack vrátil neplatný odkaz');
      }
      platform.openExternal(url);
    };
    const downloadFile = async (message: ChatMessage, file: ChatFile) => {
      const content = await requireClient().readFile({ messageId: message.id, fileId: file.id });
      const blob = new Blob([new Uint8Array(content.bytes)], { type: content.mimeType });
      platform.saveFile(blob, file.name);
    };
    return {
      react: (message, name, active) => {
        const key = `${message.id} ${name}`;
        if (reacting.current.has(key)) {
          return;
        }
        reacting.current.add(key);
        react({ messageId: message.id, name, active })
          .catch(report('Reakcia sa neuložila'))
          .finally(() => {
            reacting.current.delete(key);
          });
      },
      copy: (text) => {
        navigator.clipboard.writeText(text).then(() => {
          showToast('Skopírované');
        }, report('Nepodarilo sa skopírovať'));
      },
      openInProvider: (message) => {
        openPermalink(message).catch(report('Správu sa nepodarilo otvoriť v Slacku'));
      },
      saveEdit: async (message, text) => {
        await edit({ messageId: message.id, text });
      },
      remove: (message) => {
        remove(message.id).catch(report('Správa sa nevymazala'));
      },
      downloadFile,
    };
  }, [client, edit, platform, react, remove]);
};
