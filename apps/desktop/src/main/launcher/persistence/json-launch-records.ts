import type { LaunchRecord, LaunchRecordRepository } from '@relay/agent-launch';
import type { JsonDocument } from '@relay/local-runtime';
import {
  IsoDateTimeSchema,
  LauncherChoiceSchema,
  LauncherOutcomeSchema,
} from '@relay/shared/domain';
import { z } from 'zod';
import { QueuedDocument } from './queued-document';
import { SourceKindSchema } from './source-kind-schema';

const MAX_RECORDS = 200;

export const LaunchRecordsSchema = z.object({
  version: z.literal(1),
  records: z.array(
    z.object({
      requestKey: z.string(),
      container: z.object({
        kind: SourceKindSchema,
        workspaceId: z.string().nullable(),
        containerId: z.string(),
        name: z.string().nullable(),
        url: z.string().nullable(),
      }),
      choice: LauncherChoiceSchema,
      outcome: LauncherOutcomeSchema,
      createdAt: IsoDateTimeSchema,
    }),
  ),
});
export type LaunchRecords = z.infer<typeof LaunchRecordsSchema>;

export class JsonLaunchRecords implements LaunchRecordRepository {
  private readonly records: QueuedDocument<LaunchRecords>;

  constructor(document: JsonDocument<LaunchRecords>) {
    this.records = new QueuedDocument(document, { version: 1, records: [] });
  }

  async find(requestKey: string): Promise<LaunchRecord | null> {
    const { records } = await this.records.read();
    return records.find((record) => record.requestKey === requestKey) ?? null;
  }

  save(record: LaunchRecord): Promise<void> {
    return this.records.update((current) => ({
      ...current,
      records: [
        ...current.records.filter(({ requestKey }) => requestKey !== record.requestKey),
        record,
      ].slice(-MAX_RECORDS),
    }));
  }
}
