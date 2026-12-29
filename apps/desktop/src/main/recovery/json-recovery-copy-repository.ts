import { type RecoveryCopy, type RecoveryCopyId, RecoveryCopySchema } from '@relay/shared/domain';
import { z } from 'zod';
import { JsonFile } from '../storage/json-file';
import type { RecoveryCopyRepository } from './recovery-copy-repository';

const StoredCopiesSchema = z.array(z.unknown()).transform((items) =>
  items.flatMap((item): RecoveryCopy[] => {
    const parsed = RecoveryCopySchema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  }),
);

type Change = (copies: readonly RecoveryCopy[]) => readonly RecoveryCopy[];

export class JsonRecoveryCopyRepository implements RecoveryCopyRepository {
  private readonly file: JsonFile<typeof StoredCopiesSchema>;
  private turn: Promise<unknown> = Promise.resolve();

  constructor(path: string) {
    this.file = new JsonFile(path, StoredCopiesSchema);
  }

  list(): Promise<readonly RecoveryCopy[]> {
    return this.inTurn(() => this.read());
  }

  put(copy: RecoveryCopy): Promise<void> {
    return this.change((copies) => [...copies.filter(({ id }) => id !== copy.id), copy]);
  }

  remove(id: RecoveryCopyId): Promise<void> {
    return this.change((copies) => copies.filter((copy) => copy.id !== id));
  }

  private change(change: Change): Promise<void> {
    return this.inTurn(async () => {
      await this.file.write([...change(await this.read())]);
    });
  }

  private async read(): Promise<readonly RecoveryCopy[]> {
    return (await this.file.read()) ?? [];
  }

  private inTurn<Result>(work: () => Promise<Result>): Promise<Result> {
    const next = this.turn.then(work);
    this.turn = next.catch(() => undefined);
    return next;
  }
}
