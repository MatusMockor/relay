import { Button, Icon } from '@relay/ui';

export function DiscordInBrowser({ onOpen }: { readonly onOpen: () => void }) {
  return (
    <div className="zero small">
      <div className="zero-in">
        <span className="zero-ic" aria-hidden="true">
          <Icon name="panelRight" size={18} />
        </span>
        <h2>Discord sa tu nedá zobraziť</h2>
        <p>Vložený Discord funguje len v desktopovej aplikácii Relay.</p>
        <div className="go">
          <Button variant="primary" onClick={onOpen}>
            Otvoriť Discord
          </Button>
        </div>
      </div>
    </div>
  );
}
