import { Button } from '@relay/ui';
import { setUi } from '../../state/ui-store';
import { SectionHeader } from './SectionHeader';

export function SourceOff({ title }: { readonly title: string }) {
  return (
    <>
      <SectionHeader title={title}>
        Táto funkcia je vypnutá. Zapneš ju v časti O aplikácii.
      </SectionHeader>
      <Button
        onClick={() => {
          setUi({ overlay: { kind: 'settings', section: 'about', adding: false } });
        }}
      >
        O aplikácii
      </Button>
    </>
  );
}
