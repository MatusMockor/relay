import { useLayoutEffect } from 'react';
import { create } from 'zustand';

const useEditedMessages = create<{ readonly ids: readonly string[] }>(() => ({ ids: [] }));

export const isBeingEdited = (messageId: string): boolean =>
  useEditedMessages.getState().ids.includes(messageId);

export const useBeingEdited = (messageId: string): boolean =>
  useEditedMessages((state) => state.ids.includes(messageId));

export const useAnnouncedEdit = (messageId: string): void => {
  useLayoutEffect(() => {
    useEditedMessages.setState(({ ids }) => ({ ids: [...ids, messageId] }));
    return () => {
      useEditedMessages.setState(({ ids }) => {
        const own = ids.indexOf(messageId);
        return { ids: ids.filter((_id, index) => index !== own) };
      });
    };
  }, [messageId]);
};
