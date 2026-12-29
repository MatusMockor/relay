import { Button } from '@relay/ui';
import type { SourceFailure } from '../mail/use-folder-items';
import type { SourceId } from '../sources/merge-sources';

const FAILED: Readonly<Record<SourceId, string>> = {
  mail: 'Poštu sa nepodarilo načítať.',
  chat: 'Slack sa nepodarilo načítať.',
};

export function SourceStrips({ failures }: { readonly failures: readonly SourceFailure[] }) {
  return failures.map(({ id, retry }) => (
    <div key={id} className="src-strip" role="status">
      <span>{FAILED[id]}</span>
      <Button onClick={retry}>Skúsiť znova</Button>
    </div>
  ));
}
