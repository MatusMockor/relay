import {
  slackAppCreationUrl,
  slackManifestText,
  SLACK_APPS_URL,
  SOCKET_SCOPE,
} from '@relay/slack-core/manifest';
import { Button } from '@relay/ui';
import { useAppContext } from '../../../data/hooks/services-context';
import { CopyButton } from '../CopyButton';
import { ExternalLink } from '../ExternalLink';
import { SetupSteps } from '../SetupSteps';

const MANIFEST = slackManifestText();

export function SlackGuide() {
  const { platform } = useAppContext();
  return (
    <section className="cn-guide" aria-label="Ako získať tokeny">
      <p className="cn-lead">
        Relay sa pripája cez tvoju vlastnú aplikáciu v Slacku. Vytvoríš ju raz pre každý pracovný
        priestor a dostaneš z nej dva tokeny.
      </p>
      <SetupSteps label="Postup pre Slack">
        <li>
          <b>Vytvor aplikáciu</b>
          <p>
            Tlačidlo otvorí Slack v prehliadači s vyplneným nastavením. Vyber pracovný priestor a
            potvrď vytvorenie.
          </p>
          <div className="cn-acts">
            <Button
              onClick={() => {
                platform.openExternal(slackAppCreationUrl());
              }}
            >
              Otvoriť Slack
            </Button>
            <CopyButton text={MANIFEST} copied="Manifest je skopírovaný">
              Skopírovať manifest
            </CopyButton>
          </div>
          <details className="cn-more">
            <summary>Čo je v manifeste</summary>
            <p>
              Oprávnenia, udalosti a zapnutý Socket Mode. Ak Slack nastavenie nevyplní sám, vyber
              vytvorenie z manifestu a vlož ho.
            </p>
            <pre tabIndex={0} aria-label="Manifest aplikácie">
              {MANIFEST}
            </pre>
          </details>
        </li>
        <li>
          <b>Nainštaluj ju a skopíruj používateľský token</b>
          <p>
            V aplikácii otvor OAuth &amp; Permissions a klikni na Install to Workspace. Po povolení
            tam nájdeš používateľský token, začína sa na <code>xoxp-</code>.
          </p>
        </li>
        <li>
          <b>Vytvor token aplikácie</b>
          <p>
            Otvor Basic Information, v časti App-Level Tokens klikni na Generate Token and Scopes a
            pridaj <code>{SOCKET_SCOPE}</code>. Token sa začína na <code>xapp-</code>.
          </p>
          <p>
            Oba tokeny musia byť z tej istej aplikácie. Slack rozdiel neohlási, len by do Relay
            nechodili nové správy hneď.
          </p>
        </li>
      </SetupSteps>
      <p className="ts-hint">
        Už máš aplikáciu? Nájdeš ju v{' '}
        <ExternalLink url={SLACK_APPS_URL}>zozname aplikácií</ExternalLink>. Po zmene oprávnení ju
        treba nainštalovať znova.
      </p>
    </section>
  );
}
