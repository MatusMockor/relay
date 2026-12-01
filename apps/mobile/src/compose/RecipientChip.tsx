import type { RecipientEntry } from '@relay/client';
import type { Address } from '@relay/shared';
import { cx, Icon } from '@relay/ui';

export interface RecipientChipProps {
  readonly entry: RecipientEntry;
  readonly onRemove: () => void;
}

const invalidText = ({ name, email }: Address): string =>
  name === null ? email : `${name} <${email}>`;

const removeLabel = ({ address, valid }: RecipientEntry): string => {
  if (!valid) {
    return `Odstrániť neplatnú adresu ${invalidText(address)}`;
  }
  return address.name === null
    ? `Odstrániť príjemcu ${address.email}`
    : `Odstrániť príjemcu ${address.name} (${address.email})`;
};

export function RecipientChip({ entry, onRemove }: RecipientChipProps) {
  const { address, valid } = entry;
  return (
    <span className={cx('m-chip', !valid && 'invalid')}>
      <span className="m-chip-text">
        <span>{valid ? (address.name ?? address.email) : invalidText(address)}</span>
        {valid ? null : <small>Neplatná adresa</small>}
      </span>
      <button type="button" aria-label={removeLabel(entry)} onClick={onRemove}>
        <Icon name="x" size={14} />
      </button>
    </span>
  );
}
