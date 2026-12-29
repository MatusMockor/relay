import type { DefaultModelRepository, ModelReference } from '../../src';

export class MemoryDefaultModelRepository implements DefaultModelRepository {
  refusal: Error | null = null;
  private model: ModelReference | null = null;

  find(): Promise<ModelReference | null> {
    return Promise.resolve(structuredClone(this.model));
  }

  save({ instanceId, driverKind, model }: ModelReference): Promise<void> {
    if (this.refusal !== null) {
      return Promise.reject(this.refusal);
    }
    this.model = { instanceId, driverKind, model };
    return Promise.resolve();
  }
}
