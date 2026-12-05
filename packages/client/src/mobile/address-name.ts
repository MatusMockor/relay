import type { Address } from '@relay/shared';

export const addressNameOf = ({ name, email }: Address): string =>
  name === null || name.trim() === '' ? email : name;
