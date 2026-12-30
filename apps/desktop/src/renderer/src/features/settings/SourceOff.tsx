import { describeError } from '@relay/client';
import type { SourceKey } from '@relay/shared';
import { Button } from '@relay/ui';
import { useSetSourceHidden } from '../../data/hooks/use-source-visibility';
import { showToast } from '../../state/toast-store';
import { SOURCE_LABEL } from '../sources/source-names';
import { SectionHeader } from './SectionHeader';

interface SourceOffProps {
  readonly title: string;
  readonly sources: readonly SourceKey[];
}

export function SourceOff({ title, sources }: SourceOffProps) {
  const visibility = useSetSourceHidden();
  return (
    <>
      <SectionHeader title={title}>
        Zdroj je skrytý. Kým ho nezobrazíš, Relay ho nečíta.
      </SectionHeader>
      {sources.map((source) => (
        <Button
          key={source}
          disabled={visibility.isPending}
          onClick={() => {
            visibility.mutate(
              { source, hidden: false },
              {
                onError: (error) => {
                  showToast(describeError(error));
                },
              },
            );
          }}
        >
          {`Zobraziť ${SOURCE_LABEL[source]}`}
        </Button>
      ))}
    </>
  );
}
