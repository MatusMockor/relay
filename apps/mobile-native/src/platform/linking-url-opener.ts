import type { UrlOpener } from '@relay/local-runtime';
import { Linking } from 'react-native';

export class LinkingUrlOpener implements UrlOpener {
  async open(url: string): Promise<void> {
    await Linking.openURL(url);
  }
}
