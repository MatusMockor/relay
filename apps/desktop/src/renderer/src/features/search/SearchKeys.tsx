import { Kbd } from '@relay/ui';
import { MOD } from '../../lib/platform-keys';

const MOD_KEY = MOD.replace('+', '');

export function SearchKeys({ inMail }: { readonly inMail: boolean }) {
  return (
    <div className="pal-foot">
      <span>
        <Kbd keys={['↑', '↓']} /> vybrať
      </span>
      <span>
        <Kbd keys={['↵']} /> otvoriť
      </span>
      {inMail ? (
        <span>
          <Kbd keys={[MOD_KEY, '↵']} /> všetky výsledky v zozname
        </span>
      ) : null}
    </div>
  );
}
