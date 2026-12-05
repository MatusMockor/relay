import { shareAsync } from 'expo-sharing';
import type { ShareFile } from './attachment-opener';

const HAS_EXTENSION = /\.[A-Za-z0-9]{1,16}$/;

export const shareFile: ShareFile = (uri, contentType) =>
  shareAsync(uri, HAS_EXTENSION.test(uri) ? {} : { mimeType: contentType });
