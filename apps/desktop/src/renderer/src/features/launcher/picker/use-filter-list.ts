import type { AnchorRect } from '@relay/ui';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { type FilterOption, filterOptions } from './filter-options';

interface OpenList {
  readonly anchor: AnchorRect;
  readonly query: string;
  readonly active: string | null;
}

const MOVES: Readonly<Record<string, number>> = { ArrowDown: 1, ArrowUp: -1 };

const indexAfter = (active: number, move: number, count: number): number => {
  if (active < 0) {
    return move > 0 ? 0 : count - 1;
  }
  return (active + move + count) % count;
};

const isPlain = ({ altKey, ctrlKey, metaKey }: KeyboardEvent): boolean =>
  !altKey && !ctrlKey && !metaKey;

export const useFilterList = (
  options: readonly FilterOption[],
  value: string | null,
  onChange: (value: string) => void,
) => {
  const field = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [list, setList] = useState<OpenList | null>(null);
  const isOpen = list !== null;
  const shown = filterOptions(options, list?.query ?? '');
  const active = shown.findIndex((option) => option.value === list?.active);
  const place = (): AnchorRect | null => field.current?.getBoundingClientRect() ?? null;
  const show = (query: string) => {
    const anchor = place();
    if (anchor === null) {
      return;
    }
    const offered = filterOptions(options, query);
    const chosen = query === '' ? offered.find((option) => option.value === value) : undefined;
    setList({ anchor, query, active: (chosen ?? offered[0])?.value ?? null });
  };
  const close = () => {
    setList(null);
  };
  const pick = (option: FilterOption | undefined) => {
    if (option === undefined) {
      return;
    }
    close();
    onChange(option.value);
  };
  const setActive = (index: number) => {
    const next = shown[index]?.value ?? null;
    setList((current) => current && { ...current, active: next });
  };
  useLayoutEffect(() => {
    if (!isOpen && document.activeElement === input.current) {
      input.current?.select();
    }
  }, [isOpen, value]);
  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }
    const follow = () => {
      const anchor = field.current?.getBoundingClientRect() ?? null;
      setList((current) => current && anchor && { ...current, anchor });
    };
    window.addEventListener('resize', follow);
    window.addEventListener('scroll', follow, true);
    return () => {
      window.removeEventListener('resize', follow);
      window.removeEventListener('scroll', follow, true);
    };
  }, [isOpen]);
  const onKey = (event: KeyboardEvent): boolean => {
    if (event.key === 'Tab') {
      close();
      return true;
    }
    if (event.isComposing || !isPlain(event)) {
      return false;
    }
    const move = MOVES[event.key];
    if (move !== undefined && list !== null && shown.length > 0) {
      event.preventDefault();
      setActive(indexAfter(active, move, shown.length));
      return true;
    }
    if (event.key === 'Enter' && list !== null) {
      event.preventDefault();
      pick(shown[active]);
      return true;
    }
    return false;
  };
  return { field, input, list, active, shown, show, close, pick, setActive, onKey };
};
