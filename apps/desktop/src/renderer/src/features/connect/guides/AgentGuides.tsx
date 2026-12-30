import { SetupSteps } from '../SetupSteps';

export function T3AddressGuide() {
  return (
    <SetupSteps label="Kde nájdeš adresy T3 Code">
      <li>
        <b>Adresa MCP servera</b>
        <p>
          V T3 Code otvor Settings &gt; Sharing &amp; access a skopíruj MCP URL. Na serveri ju
          vypíše príkaz <code>t3 mcp url</code>.
        </p>
      </li>
      <li>
        <b>Adresa webu</b>
        <p>
          Relay na nej otvára vlákna. Ak používaš T3 Connect, zadaj{' '}
          <code>https://app.t3.codes</code>.
        </p>
      </li>
    </SetupSteps>
  );
}

export function T3PairingGuide() {
  return (
    <SetupSteps label="Ako získať párovací kód">
      <li>
        <p>Na počítači, kde beží T3 Code, spusti v termináli:</p>
        <code className="cn-cmd">t3 auth pairing create --scope orchestration:read</code>
      </li>
      <li>
        <p>
          Vypísaný kód vlož sem. Platí raz a len na čítanie. Kód s väčšími právami Relay pri
          prehľade odmietne.
        </p>
      </li>
    </SetupSteps>
  );
}

export function HermesGuide() {
  return (
    <SetupSteps label="Kde nájdeš údaje pre Hermes">
      <li>
        <b>Adresa</b>
        <p>
          Tá, na ktorej otváraš web Hermesa v prehliadači. Musí sa začínať na https://, okrem
          Hermesa na tomto počítači.
        </p>
      </li>
      <li>
        <b>Poskytovateľ prihlásenia</b>
        <p>
          V prehliadači otvor svoju adresu s koncom <code>/api/status</code>. Názov je v položke{' '}
          <code>auth_providers</code>, napríklad <code>nous</code>.
        </p>
      </li>
      <li>
        <b>Prihlásenie</b>
        <p>Po uložení adresy sa prihlásiš v prehliadači.</p>
      </li>
    </SetupSteps>
  );
}

export function PaperclipGuide() {
  return (
    <SetupSteps label="Ktorá adresa patrí Paperclipu">
      <li>
        <b>Paperclip beží na tomto počítači</b>
        <p>
          Vyber Priamo a zadaj <code>http://localhost:3100</code>, ak si nemenil port.
        </p>
      </li>
      <li>
        <b>Paperclip beží na inom počítači</b>
        <p>
          Vyber Cez SSH, zadaj server, na ktorý sa prihlasuješ z terminálu, a port Paperclipu,
          zvyčajne 3100.
        </p>
      </li>
    </SetupSteps>
  );
}
