import type { FeedRules } from './feed-rules.ts';
import type { UpdateManifest } from './update-manifest.ts';

const expectedZip = (manifest: UpdateManifest): string => `relay-${manifest.version}-arm64-mac.zip`;

const foreignEntries = (manifest: UpdateManifest): string[] =>
  manifest.files
    .filter((entry) => entry.url !== expectedZip(manifest))
    .map((entry) => `${entry.url}: not the arm64 ZIP of ${manifest.version}`);

const zipProblems = (manifest: UpdateManifest): string[] => {
  const name = expectedZip(manifest);
  const count = manifest.files.filter((entry) => entry.url === name).length;
  return count === 1 ? [] : [`expected one ${name} entry, found ${count}`];
};

export const macFeedRules: FeedRules = {
  archs: (manifest) => (zipProblems(manifest).length === 0 ? ['arm64'] : []),
  problems: (manifest) => [...foreignEntries(manifest), ...zipProblems(manifest)],
};
