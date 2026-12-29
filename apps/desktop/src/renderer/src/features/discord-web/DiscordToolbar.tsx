import { Button, Icon } from '@relay/ui';
import type { ReactNode } from 'react';

export interface DiscordToolbarProps {
  readonly onBack: () => void;
  readonly onOpenInBrowser: () => void;
  readonly children?: ReactNode;
}

export function DiscordToolbar({ onBack, onOpenInBrowser, children }: DiscordToolbarProps) {
  return (
    <div className="dw-bar" role="toolbar" aria-label="Discord">
      <Button variant="ghost" className="dw-back" onClick={onBack}>
        <Icon name="back" /> Späť do Relay
      </Button>
      {children}
      <Button onClick={onOpenInBrowser}>Otvoriť v prehliadači</Button>
    </div>
  );
}
