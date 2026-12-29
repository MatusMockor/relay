import type { DiscordWebTarget } from '@relay/shared';
import { Button, ConfirmDialog, Icon, IconButton, Switch } from '@relay/ui';
import { useRef, useState } from 'react';
import { showToast } from '../../state/toast-store';
import type { DiscordWebClient } from './discord-web-client';
import { DiscordSubstitute } from './DiscordSubstitute';
import { DiscordToolbar } from './DiscordToolbar';
import { useDiscordFrame } from './use-discord-frame';
import { useDiscordNotifications } from './use-discord-notifications';
import { useFrameCovered } from './use-frame-covered';

export interface EmbeddedDiscordProps {
  readonly client: DiscordWebClient;
  readonly target: DiscordWebTarget;
  readonly label: string;
  readonly onBack: () => void;
  readonly onOpenInBrowser: () => void;
}

type ForgetStep = 'idle' | 'confirming' | 'running';

export function EmbeddedDiscord({
  client,
  target,
  label,
  onBack,
  onOpenInBrowser,
}: EmbeddedDiscordProps) {
  const frame = useRef<HTMLDivElement>(null);
  const [forgetStep, setForgetStep] = useState<ForgetStep>('idle');
  const covered = useFrameCovered() || forgetStep !== 'idle';
  const { status, reload } = useDiscordFrame({ client, frame, target, covered });
  const notifications = useDiscordNotifications(client);
  const forget = () => {
    setForgetStep('running');
    client.forget().then(
      () => {
        showToast('Discord je odhlásený a jeho dáta sú zmazané');
        onBack();
      },
      () => {
        setForgetStep('idle');
        showToast('Dáta Discordu sa nepodarilo zmazať');
      },
    );
  };
  return (
    <section className="dw" aria-label={`Discord - ${label}`}>
      <DiscordToolbar label={label} onBack={onBack} onOpenInBrowser={onOpenInBrowser}>
        <span className="dw-notify">
          Upozornenia
          <Switch
            label="Upozornenia z Discordu"
            checked={notifications.enabled === true}
            disabled={notifications.enabled === null}
            onChange={notifications.setEnabled}
          />
        </span>
        <IconButton label="Načítať znova" side="above" onClick={reload}>
          <Icon name="refresh" />
        </IconButton>
        <Button
          variant="ghost"
          onClick={() => {
            setForgetStep('confirming');
          }}
        >
          Odhlásiť a zabudnúť
        </Button>
      </DiscordToolbar>
      <div ref={frame} className="dw-frame">
        <DiscordSubstitute status={status} onRetry={reload} />
      </div>
      {forgetStep === 'confirming' ? (
        <ConfirmDialog
          title="Odhlásiť a zabudnúť Discord?"
          text="Relay zmaže prihlásenie a všetky dáta Discordu v tomto zariadení. Prihlásenie môžeš úplne zrušiť v nastaveniach Discordu v časti Zariadenia."
          confirmLabel="Odhlásiť a zabudnúť"
          onConfirm={forget}
          onCancel={() => {
            setForgetStep('idle');
          }}
        />
      ) : null}
    </section>
  );
}
