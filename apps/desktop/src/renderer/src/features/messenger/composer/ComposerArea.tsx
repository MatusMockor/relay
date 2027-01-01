import type { KeyboardEvent, RefObject, TextareaHTMLAttributes } from 'react';

type PassedAttributes = Pick<
  TextareaHTMLAttributes<HTMLTextAreaElement>,
  | 'aria-activedescendant'
  | 'aria-autocomplete'
  | 'aria-controls'
  | 'onBlur'
  | 'onPaste'
  | 'placeholder'
  | 'readOnly'
  | 'rows'
>;

export interface ComposerAreaProps extends PassedAttributes {
  readonly area: RefObject<HTMLTextAreaElement | null>;
  readonly label: string;
  readonly value: string;
  readonly intercept?: (event: KeyboardEvent<HTMLTextAreaElement>) => boolean;
  readonly onText: (text: string, caret: number) => void;
  readonly onSubmit: () => void;
  readonly onCancel?: (() => void) | undefined;
}

const claim = (event: KeyboardEvent): void => {
  event.preventDefault();
  event.stopPropagation();
};

export function ComposerArea({
  area,
  label,
  value,
  intercept,
  onText,
  onSubmit,
  onCancel,
  rows = 1,
  ...attributes
}: ComposerAreaProps) {
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing || intercept?.(event) === true) {
      return;
    }
    if (event.key === 'Escape' && onCancel !== undefined) {
      claim(event);
      onCancel();
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      event.currentTarget.blur();
      return;
    }
    if (event.key !== 'Enter' || event.shiftKey) {
      return;
    }
    event.preventDefault();
    if (!event.repeat) {
      onSubmit();
    }
  };
  return (
    <textarea
      ref={area}
      rows={rows}
      aria-label={label}
      value={value}
      onChange={(event) => {
        onText(event.target.value, event.target.selectionStart);
      }}
      onKeyDown={onKeyDown}
      {...attributes}
    />
  );
}
