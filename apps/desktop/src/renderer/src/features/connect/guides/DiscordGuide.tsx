import { ExternalLink } from '../ExternalLink';
import { SetupSteps } from '../SetupSteps';

const DISCORD_WEB_URL = 'https://discord.com/channels/@me';

export function DiscordGuide() {
  return (
    <SetupSteps label="Kde nájdeš odkaz na kanál">
      <li>
        <p>
          Otvor <ExternalLink url={DISCORD_WEB_URL}>Discord v prehliadači</ExternalLink> a prejdi na
          server alebo kanál.
        </p>
      </li>
      <li>
        <p>
          Skopíruj adresu z riadka prehliadača a vlož ju do prvého poľa. Relay z nej vyplní server
          aj kanál.
        </p>
      </li>
    </SetupSteps>
  );
}
