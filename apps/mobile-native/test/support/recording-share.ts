export interface SharedFile {
  readonly uri: string;
  readonly contentType: string;
}

export interface RecordingShare {
  readonly shared: SharedFile[];
  readonly share: (uri: string, contentType: string) => Promise<void>;
}

export const recordingShare = (failures: readonly Error[] = []): RecordingShare => {
  const pending = [...failures];
  const shared: SharedFile[] = [];
  return {
    shared,
    share: (uri, contentType) => {
      const failure = pending.shift();
      if (failure !== undefined) {
        return Promise.reject(failure);
      }
      shared.push({ uri, contentType });
      return Promise.resolve();
    },
  };
};
