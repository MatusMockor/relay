import type { LaunchRecord, LaunchRecordRepository } from '@relay/agent-launch';
import type { JsonDocument } from '@relay/local-runtime';
import {
  IsoDateTimeSchema,
  LauncherChoiceSchema,
  LauncherOutcomeSchema,
} from '@relay/shared/domain';
import { z } from 'zod';
import { belongsTo, type ContainerGroup } from './connection-history';
import { withinLimit } from './launch-record-limit';
import { QueuedDocument } from './queued-document';
import { SourceKindSchema } from './source-kind-schema';
import { createdAt, unsettledAmong } from './unsettled-records';

const MAX_RECORDS = 200;

export const LaunchRecordsSchema = z.object({
  version: z.literal(1),
  records: z.array(
    z.object({
      requestKey: z.string(),
      sourceFingerprint: z.string().default(''),
      container: z.object({
        kind: SourceKindSchema,
        workspaceId: z.string().nullable(),
        containerId: z.string(),
        name: z.string().nullable(),
        url: z.string().nullable(),
      }),
      choice: LauncherChoiceSchema,
      remember: z.boolean().default(false),
      outcome: LauncherOutcomeSchema,
      isFollowUpPending: z.boolean().default(false),
      createdAt: IsoDateTimeSchema,
      signInKey: z.string().optional(),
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

  async findBySource(sourceFingerprint: string): Promise<LaunchRecord[]> {
    const { records } = await this.records.read();
    return records.filter((record) => record.sourceFingerprint === sourceFingerprint);
  }

  forget(group: ContainerGroup, keepUnsettledSince: Date): Promise<void> {
    return this.records.update((current) => {
      const unsettled = unsettledAmong(current.records);
      return {
        ...current,
        records: current.records.filter(
          (record) =>
            !belongsTo(group, record.container) ||
            (unsettled.has(record) && createdAt(record) > keepUnsettledSince.getTime()),
        ),
      };
    });
  }

  save(record: LaunchRecord): Promise<void> {
    return this.records.update((current) => ({
      ...current,
      records: withinLimit(
        [...current.records.filter(({ requestKey }) => requestKey !== record.requestKey), record],
        MAX_RECORDS,
      ),
    }));
  }
}
