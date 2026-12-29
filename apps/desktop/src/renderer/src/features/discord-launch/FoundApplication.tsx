import { type DiscordLaunchFound, DiscordUserIdSchema } from '@relay/shared';
import { Button } from '@relay/ui';
import { useState } from 'react';
import { ConnectInput } from '../settings/task-systems/ConnectInput';
import { ConcernList } from './ConcernList';
import { leavesHistory, needsOwner, ownerText, STARTS_EMPTY } from './verification-labels';

export interface FoundApplicationProps {
  readonly found: DiscordLaunchFound;
  readonly pending: boolean;
  readonly onConfirm: (ownerId: string | null) => void;
  readonly onClose: () => void;
}

export function FoundApplication({ found, pending, onConfirm, onClose }: FoundApplicationProps) {
  const { application, concerns, knownOwnerId, owner } = found;
  const [entered, setEntered] = useState(knownOwnerId ?? '');
  const [error, setError] = useState<string | undefined>(undefined);
  const asksForId = owner.kind !== 'user';
  const confirm = () => {
    if (!asksForId) {
      onConfirm(null);
      return;
    }
    const parsed = DiscordUserIdSchema.safeParse(entered);
    setError(parsed.error?.issues[0]?.message);
    if (parsed.success) {
      onConfirm(parsed.data);
    }
  };
  return (
    <section className="dl-card" aria-label={`Aplikácia ${application.name}`}>
      <dl>
        <dt>Aplikácia</dt>
        <dd>
          {application.name} <small>{application.id}</small>
        </dd>
        <dt>Vlastník</dt>
        <dd>
          {ownerText(owner)} {owner.kind === 'user' ? <small>{owner.id}</small> : null}
        </dd>
      </dl>
      <ConcernList applicationId={application.id} concerns={concerns} />
      {needsOwner(found) ? (
        <form
          className="ts-form dl-form"
          aria-label="Potvrdenie vlastníka"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            confirm();
          }}
        >
          {asksForId ? (
            <>
              <ConnectInput
                label="Tvoje ID používateľa"
                inputMode="numeric"
                value={entered}
                error={error}
                disabled={pending}
                onChange={(event) => {
                  setEntered(event.target.value);
                }}
              />
              <p className="ts-hint">
                V Discorde zapni User Settings &gt; Advanced &gt; Developer Mode, klikni pravým na
                svoj profil a zvoľ Copy User ID.
              </p>
            </>
          ) : null}
          <p className="dl-note">Službu bude môcť používať iba tento účet.</p>
          {leavesHistory(found, entered) ? (
            <p className="dl-note" role="status">
              {STARTS_EMPTY}
            </p>
          ) : null}
          <div className="ts-form-acts">
            <Button type="submit" variant="primary" disabled={pending}>
              Som to ja
            </Button>
            <Button disabled={pending} onClick={onClose}>
              Zrušiť
            </Button>
          </div>
        </form>
      ) : (
        <Button onClick={onClose}>Zavrieť</Button>
      )}
    </section>
  );
}
