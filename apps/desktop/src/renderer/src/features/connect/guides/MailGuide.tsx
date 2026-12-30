import { SetupSteps } from '../SetupSteps';

export function MailGuide() {
  return (
    <SetupSteps label="Ako pripojiť schránku">
      <li>
        <b>Gmail</b>
        <p>Klikni na Prihlásiť cez Google a povoľ prístup v prehliadači. Heslo netreba.</p>
      </li>
      <li>
        <b>Iná schránka</b>
        <p>
          Zadaj e-mail a heslo k schránke. Ak máš dvojstupňové overenie, poskytovateľ zvyčajne
          vyžaduje heslo aplikácie, vytvoríš ho v zabezpečení svojho účtu.
        </p>
      </li>
      <li>
        <b>Servery</b>
        <p>
          Relay ich odhadne podľa adresy. Ak sa nepripojí, over IMAP a SMTP server v pomoci
          poskytovateľa.
        </p>
      </li>
    </SetupSteps>
  );
}
