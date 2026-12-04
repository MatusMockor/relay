import type { DocumentName, PlatformDocuments } from '@relay/mobile-core';
import { File, Paths } from 'expo-file-system';

const documentFile = (name: DocumentName): File => new File(Paths.document, `${name}.json`);

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
};

export class FileJsonDocuments implements PlatformDocuments {
  async read(name: DocumentName): Promise<unknown> {
    const file = documentFile(name);
    if (!file.exists) {
      return null;
    }
    return parseJson(await file.text());
  }

  async write(name: DocumentName, value: unknown): Promise<void> {
    await documentFile(name).write(JSON.stringify(value));
  }
}
