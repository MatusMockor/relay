import { createDemoMailClient } from '@relay/client/demo';
import type { ReactElement } from 'react';
import { demoMailPages } from './demo-mail-pages';
import { RecordingAttachmentOpener } from './recording-attachment-opener';
import { RecordingUrlOpener } from './recording-url-opener';
import { renderWithClient } from './render-app';

export const renderWithUrls = async (element: ReactElement): Promise<RecordingUrlOpener> => {
  const client = createDemoMailClient();
  const urls = new RecordingUrlOpener();
  await renderWithClient(client, element, {
    pages: demoMailPages(client),
    urls,
    attachments: new RecordingAttachmentOpener(),
  });
  return urls;
};
