import { ServerUrlSchema } from '@relay/shared';
import { Button, Kbd } from '@relay/ui';
import { useState } from 'react';
import { normalizeServerUrl } from '../../data/remote/ServerApi';
import { useAppContext } from '../../data/hooks/services-context';
import { useFormFocus } from '../connect/use-form-focus';
import { OnboardingField } from './OnboardingField';
import { OnboardingFrame } from './OnboardingFrame';

export const validateServerInput = (input: string): string | null => {
  if (input.trim() === '') {
    return 'Zadaj adresu servera, napríklad https://relay.domov.sk';
  }
  return ServerUrlSchema.safeParse(normalizeServerUrl(input)).success
    ? null
    : 'Adresa servera nie je platná. Použi tvar https://server.sk bez ? a #.';
};

export function ServerStep() {
  const { session } = useAppContext();
  const [value, setValue] = useState('');
  const [error, setError] = useState<{ readonly text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const form = useFormFocus({ errors: error, focusFirst: true });
  const submit = () => {
    const invalid = validateServerInput(value);
    if (invalid !== null) {
      setError({ text: invalid });
      return;
    }
    const url = normalizeServerUrl(value);
    setBusy(true);
    session
      .verifyServer(url)
      .catch(() => {
        setError({
          text: `Na adrese ${url} neodpovedá Relay server. Skontroluj adresu a či server beží.`,
        });
      })
      .finally(() => {
        setBusy(false);
      });
  };
  return (
    <OnboardingFrame
      title="Pripojiť k serveru"
      lead="Zadaj adresu svojho Relay servera. Overíme, či odpovedá, a potom sa prihlásiš alebo zaregistruješ."
      step={1}
      onBack={() => {
        session.goTo('welcome', null);
      }}
    >
      <form
        ref={form}
        className="form"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <OnboardingField
          label="Adresa servera"
          inputMode="url"
          placeholder="https://relay.domov.sk"
          value={value}
          error={error?.text ?? null}
          onChange={(event) => {
            setValue(event.target.value);
            setError(null);
          }}
        />
        <div className="btns">
          <Button variant="primary" type="submit" disabled={busy} title="Pokračovať (Enter)">
            {busy ? (
              'Overujem…'
            ) : (
              <>
                Pokračovať <Kbd keys={['↵']} />
              </>
            )}
          </Button>
        </div>
      </form>
    </OnboardingFrame>
  );
}
