import { createDemoMailClient } from '@relay/client/demo';
import type { ReactElement } from 'react';
import { RecordingUrlOpener } from './recording-url-opener';
import { renderWithClient, testServices } from './render-app';

export const renderWithUrls = async (element: ReactElement): Promise<RecordingUrlOpener> => {
  const client = createDemoMailClient();
  const urls = new RecordingUrlOpener();
  await renderWithClient(client, element, { ...testServices(client), urls });
  return urls;
};
