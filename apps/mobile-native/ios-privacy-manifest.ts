import type { ExpoConfig } from 'expo/config';

type PrivacyManifest = NonNullable<NonNullable<ExpoConfig['ios']>['privacyManifests']>;

const accessedApi = (type: string, reason: string) => ({
  NSPrivacyAccessedAPIType: type,
  NSPrivacyAccessedAPITypeReasons: [reason],
});

export const PRIVACY_MANIFEST: PrivacyManifest = {
  NSPrivacyTracking: false,
  NSPrivacyTrackingDomains: [],
  NSPrivacyCollectedDataTypes: [],
  NSPrivacyAccessedAPITypes: [
    accessedApi('NSPrivacyAccessedAPICategoryUserDefaults', 'CA92.1'),
    accessedApi('NSPrivacyAccessedAPICategoryFileTimestamp', 'C617.1'),
    accessedApi('NSPrivacyAccessedAPICategorySystemBootTime', '35F9.1'),
    accessedApi('NSPrivacyAccessedAPICategoryDiskSpace', 'E174.1'),
  ],
};
