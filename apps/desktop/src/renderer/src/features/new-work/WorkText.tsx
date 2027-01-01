import { type ReactNode, useEffect, useRef } from 'react';
import { isLocked, useNewWorkStore, writeText } from './state/new-work-store';

const isBusyInDialog = (element: Element | null): boolean => {
  const dialog = element?.closest('[role="dialog"]') ?? null;
  return dialog !== null && dialog !== element;
};

export interface WorkTextProps {
  readonly placeholder: string;
  readonly maxLength: number;
  readonly children?: ReactNode;
}

export function WorkText({ placeholder, maxLength, children }: WorkTextProps) {
  const text = useNewWorkStore((state) => state.text);
  const locked = useNewWorkStore(isLocked);
  const area = useRef<HTMLTextAreaElement>(null);
  const tooLong = text.length > maxLength;
  useEffect(() => {
    const element = area.current;
    if (element === null || isBusyInDialog(document.activeElement)) {
      return;
    }
    element.focus();
    element.setSelectionRange(element.value.length, element.value.length);
  }, []);
  return (
    <>
      <div className="nw-field">
        <textarea
          ref={area}
          className="nw-text"
          aria-label="Zadanie"
          aria-invalid={tooLong || undefined}
          placeholder={placeholder}
          value={text}
          readOnly={locked}
          onChange={(event) => {
            writeText(event.target.value);
          }}
        />
        {children}
      </div>
      {tooLong ? (
        <p className="nw-bad" role="alert">
          {`Zadanie je dlhšie ako ${maxLength.toLocaleString('sk-SK')} znakov.`}
        </p>
      ) : null}
    </>
  );
}
