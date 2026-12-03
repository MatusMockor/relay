import { randomUUID } from 'node:crypto';
import type { IdGenerator } from '@relay/engine';
import type { EntityIdMap, EntityKind } from '@relay/shared/domain';

export class RandomIds implements IdGenerator {
  generate<Kind extends EntityKind>(kind: Kind): EntityIdMap[Kind] {
    return `${kind}_${randomUUID().replaceAll('-', '')}` as EntityIdMap[Kind];
  }
}
