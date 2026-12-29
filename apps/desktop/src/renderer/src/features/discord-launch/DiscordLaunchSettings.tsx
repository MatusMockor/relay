import { describeError } from '@relay/client';
import { ConnectionSettings } from '../launcher/settings/ConnectionSettings';
import { SettingsGroup } from '../settings/SettingsGroup';
import { ApplicationPanel } from './ApplicationPanel';
import { CommandsPanel } from './CommandsPanel';
import type { DiscordLaunchClient } from './discord-launch-client';
import { DoctorPanel } from './DoctorPanel';
import { ServicePanel } from './ServicePanel';
import { TaskFailure } from './TaskFailure';
import { DISCORD_LAUNCH_SCOPE, useDiscordLaunchState } from './use-discord-launch';

export function DiscordLaunchSettings({ client }: { readonly client: DiscordLaunchClient }) {
  const state = useDiscordLaunchState(client);
  if (state.data === undefined) {
    return state.error === null ? (
      <p role="status">Načítavam nastavenie…</p>
    ) : (
      <TaskFailure failure={describeError(state.error)} />
    );
  }
  const { application, defaultServerUrl } = state.data;
  return (
    <>
      <ServicePanel client={client} state={state.data} />
      <DoctorPanel client={client} />
      <SettingsGroup title="Discord aplikácia" />
      <ApplicationPanel client={client} state={state.data} />
      {application === null ? null : (
        <CommandsPanel key={application.id} client={client} application={application} />
      )}
      <SettingsGroup title="T3 Code" />
      <p className="lch-note">
        Služba má vlastné prihlásenie a smie iba kontrolovať a navrhovať. Párovací kód vytvoríš v T3
        Code v časti Settings &gt; Sharing &amp; access &gt; Create link. Skopíruj iba kód, nie celý
        odkaz.
      </p>
      <ConnectionSettings
        client={client}
        scope={DISCORD_LAUNCH_SCOPE}
        defaultServerUrl={defaultServerUrl}
        offersEdits={false}
      />
    </>
  );
}
