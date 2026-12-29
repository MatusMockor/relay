import type { DiscordWebTarget } from '@relay/shared';
import { Button, ConfirmDialog, Icon, IconButton } from '@relay/ui';
import { useEffect, useRef, useState } from 'react';
import { showToast } from '../../state/toast-store';
import type { DiscordWebClient } from './discord-web-client';
import { DiscordSubstitute } from './DiscordSubstitute';
import { DiscordToolbar } from './DiscordToolbar';
import { useDiscordFrame } from './use-discord-frame';
import { useToastClearance } from './use-toast-clearance';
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
  const view = useRef<HTMLElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useToastClearance(view);
  const [forgetStep, setForgetStep] = useState<ForgetStep>('idle');
  const covered = useFrameCovered() || forgetStep !== 'idle';
  const { status, reload } = useDiscordFrame({ client, frame, target, covered });
  const forget = () => {
    setForgetStep('running');
    client.forget().then(
      () => {
        showToast('Discord je odhlásený a jeho dáta sú zmazané');
        if (!mounted.current) {
          return;
        }
        onBack();
      },
      () => {
        setForgetStep('idle');
        showToast('Dáta Discordu sa nepodarilo zmazať');
      },
    );
  };
  return (
    <section ref={view} className="dw" aria-label={`Discord - ${label}`}>
      <DiscordToolbar onBack={onBack} onOpenInBrowser={onOpenInBrowser}>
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
