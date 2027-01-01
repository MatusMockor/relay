import { Button, type ButtonProps } from '@relay/ui';

const ACT_KEYS: ReadonlySet<string> = new Set(['Enter', ' ']);

export function ActButton({ onClick, ...props }: ButtonProps) {
  return (
    <Button
      {...props}
      onKeyDown={(event) => {
        if (event.repeat && ACT_KEYS.has(event.key)) {
          event.preventDefault();
        }
      }}
      onClick={(event) => {
        if (event.detail <= 1) {
          onClick?.(event);
        }
      }}
    />
  );
}
