import { Button, Icon } from '@relay/ui';
import type { ReactNode } from 'react';

export interface DiscordToolbarProps {
  readonly label: string;
  readonly onBack: () => void;
  readonly onOpenInBrowser: () => void;
  readonly children?: ReactNode;
}

export function DiscordToolbar({ label, onBack, onOpenInBrowser, children }: DiscordToolbarProps) {
  return (
    <div className="dw-bar" role="toolbar" aria-label="Discord">
      <Button variant="ghost" onClick={onBack}>
        <Icon name="back" /> Späť do Relay
      </Button>
      <span className="dw-label">{label}</span>
      {children}
      <Button onClick={onOpenInBrowser}>Otvoriť v prehliadači</Button>
    </div>
  );
}
