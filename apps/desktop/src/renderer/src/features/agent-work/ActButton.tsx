import { Button, type ButtonProps } from '@relay/ui';
import { useState } from 'react';
import { isActKey, pressStartedAt } from './press/press-clock';
import { usePressGuard } from './press/press-guard';

export interface ActButtonProps extends ButtonProps {
  readonly meaning: string;
}

function GuardedButton({ onClick, ...props }: ButtonProps) {
  const { settling, since } = usePressGuard();
  const [shownAt] = useState(() => performance.now());
  return (
    <Button
      {...props}
      aria-disabled={settling ? true : undefined}
      onMouseDown={(event) => {
        if (settling || event.detail > 1) {
          event.preventDefault();
        }
      }}
      onKeyDown={(event) => {
        if (event.repeat && isActKey(event.key)) {
          event.preventDefault();
        }
      }}
      onClick={(event) => {
        if (
          settling ||
          event.detail > 1 ||
          pressStartedAt(event.detail) < Math.max(shownAt, since)
        ) {
          return;
        }
        onClick?.(event);
      }}
    />
  );
}

export function ActButton({ meaning, ...props }: ActButtonProps) {
  return <GuardedButton key={meaning} {...props} />;
}
