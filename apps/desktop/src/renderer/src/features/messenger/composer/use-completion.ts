import { type KeyboardEvent, useState } from 'react';
import { completionAction } from '../../emoji/completion-action';

export interface CompletionOffer<Completion, Option> {
  readonly completion: Completion | null;
  readonly active: number;
  readonly setActive: (index: number) => void;
  readonly offer: (completion: Completion | null) => void;
  readonly close: () => void;
  readonly pick: (option: Option) => void;
  readonly onKey: (event: KeyboardEvent) => boolean;
}

export const useCompletion = <Option, Completion extends { readonly options: readonly Option[] }>(
  onPick: (completion: Completion, option: Option) => void,
): CompletionOffer<Completion, Option> => {
  const [completion, setCompletion] = useState<Completion | null>(null);
  const [active, setActive] = useState(0);
  const close = () => {
    setCompletion(null);
  };
  const offer = (next: Completion | null) => {
    setActive(0);
    setCompletion(next);
  };
  const pick = (option: Option) => {
    if (completion === null) {
      return;
    }
    close();
    onPick(completion, option);
  };
  const onKey = (event: KeyboardEvent): boolean => {
    const action = completion === null ? null : completionAction(event.key, active, completion);
    if (action === null) {
      return false;
    }
    event.preventDefault();
    if (action.kind === 'move') {
      setActive(action.active);
    }
    if (action.kind === 'close') {
      close();
    }
    if (action.kind === 'pick') {
      pick(action.option);
    }
    return true;
  };
  return { completion, active, setActive, offer, close, pick, onKey };
};
