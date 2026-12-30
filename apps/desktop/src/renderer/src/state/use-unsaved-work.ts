import { useEffect, useRef } from 'react';
import { holdEditor, type UnsavedWork } from './unsaved-work';

export const useUnsavedWork = (work: Omit<UnsavedWork, 'id'>): void => {
  const current = useRef(work);
  current.current = work;
  useEffect(
    () =>
      holdEditor({
        id: crypto.randomUUID(),
        text: () => current.current.text(),
        save: (text) => current.current.save(text),
        draftId: () => current.current.draftId(),
        copyable: () => current.current.copyable?.() ?? true,
      }),
    [],
  );
};
