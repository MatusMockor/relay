import type { ModelReference } from './directory';

export interface DefaultModelRepository {
  find(): Promise<ModelReference | null>;
  save(model: ModelReference): Promise<void>;
}
